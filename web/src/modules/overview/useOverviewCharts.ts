import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { overviewRepository, type OverviewStats, type OverviewDay, type OverviewMetric, type SleepRecord, type WeightOverview } from '@/api'
import { chartLines, rangeStart, newestSleepFirst, type ChartPeriod } from './chartPresentation'
import { shiftIsoDate as shiftDay } from '@/shared'

const key = 'shtab:overview:lines'
function storedLines(): OverviewMetric[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Array.isArray(value)) return chartLines.filter(line => value.includes(line.key)).map(line => line.key)
  } catch { /* Use default selection. */ }
  return chartLines.map(line => line.key)
}
export function useOverviewCharts(today: Ref<string>) {
  const history = shallowRef<OverviewDay[]>([]), weight = shallowRef<WeightOverview | null>(null)
  const period = ref<ChartPeriod>('30'), selected = ref<OverviewMetric[]>(storedLines())
  const loading = ref(false), error = ref(''), weightError = ref(''), averagesError = ref('')
  const averages = shallowRef<OverviewStats | null>(null), averagesLoading = ref(false)
  const sleepCount = ref(14), sleepRecords = ref(new Map<string, SleepRecord | null>()), sleepErrors = ref(new Set<string>())
  const ready = ref(false)
  const from = computed(() => today.value ? rangeStart(today.value, period.value, history.value, weight.value?.points) : '')
  const days = computed(() => history.value.filter(day => day.date >= from.value && day.date <= today.value))
  const sleepDays = computed(() => newestSleepFirst(days.value))
  const visibleSleep = computed(() => sleepDays.value.slice(0, sleepCount.value))
  let generation = 0, statsGeneration = 0, sleepGeneration = 0, disposed = false
  const inFlight = new Map<string, Promise<void>>()
  async function load() {
    if (!today.value) return
    const id = ++generation
    ready.value = false; loading.value = true; error.value = ''; weightError.value = ''; weight.value = null
    try {
      const start = shiftDay(today.value, -399)
      const [rows, weights] = await Promise.allSettled([overviewRepository.days(start, today.value), overviewRepository.weight(start, today.value)])
      if (disposed || id !== generation) return
      if (rows.status === 'rejected') throw rows.reason
      history.value = rows.value
      if (weights.status === 'fulfilled') weight.value = weights.value
      else weightError.value = 'Не удалось загрузить вес.'
      ready.value = true
    } catch (cause) {
      if (!disposed && id === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить графики.'
    } finally { if (!disposed && id === generation) loading.value = false }
  }
  async function loadAverages() {
    const id = ++statsGeneration
    averages.value = null; averagesError.value = ''
    if (!ready.value || !from.value) return
    averagesLoading.value = true
    try {
      const result = await overviewRepository.averages(from.value, today.value)
      if (!disposed && id === statsGeneration) averages.value = result
    } catch { if (!disposed && id === statsGeneration) averagesError.value = 'Средние временно недоступны.' }
    finally { if (!disposed && id === statsGeneration) averagesLoading.value = false }
  }
  function fetchSleep(day: OverviewDay): Promise<void> {
    if (sleepRecords.value.has(day.date)) return Promise.resolve()
    const existing = inFlight.get(day.date)
    if (existing) return existing
    if (day.bedLocal == null && day.wakeLocal == null) { sleepRecords.value.set(day.date, null); return Promise.resolve() }
    const request = overviewRepository.sleep(day.date).then(record => {
      if (!disposed) { sleepRecords.value.set(day.date, record); sleepErrors.value.delete(day.date) }
    }).catch(() => { if (!disposed) sleepErrors.value.add(day.date) }).finally(() => { inFlight.delete(day.date) })
    inFlight.set(day.date, request)
    return request
  }
  async function loadSleep() {
    const id = ++sleepGeneration
    if (!ready.value) return
    const rows = visibleSleep.value
    for (let start = 0; start < rows.length; start += 3) {
      if (disposed || id !== sleepGeneration) return
      await Promise.all(rows.slice(start, start + 3).map(fetchSleep))
    }
  }
  function toggle(line: OverviewMetric) { selected.value = selected.value.includes(line) ? selected.value.filter(value => value !== line) : [...selected.value, line] }
  watch(selected, value => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Choice works without storage. */ } })
  watch(today, () => { history.value = []; sleepRecords.value.clear(); sleepErrors.value.clear(); void load() }, { immediate: true })
  watch([from, ready], () => { sleepCount.value = 14; void loadAverages() })
  watch([visibleSleep, ready], () => { void loadSleep() })
  onBeforeUnmount(() => { disposed = true; generation++; statsGeneration++; sleepGeneration++ })
  return { history, weight, period, selected, loading, error, weightError, averagesError, averages, averagesLoading, days, from, sleepDays, visibleSleep, sleepRecords, sleepErrors, sleepCount, load, loadSleep, toggle }
}
