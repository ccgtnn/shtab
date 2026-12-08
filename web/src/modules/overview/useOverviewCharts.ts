import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { overviewRepository, type OverviewStats, type OverviewDay, type OverviewMetric, type SleepRecord, type WeightOverview } from '@/api'
import { chartLines, rangeStart, newestSleepFirst, type ChartPeriod } from './chartPresentation'
import { sleepRevision,shiftIsoDate as shiftDay } from '@/shared'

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
  const loading = ref(false), weightLoading = ref(false), error = ref(''), weightError = ref(''), averagesError = ref('')
  const averages = shallowRef<OverviewStats | null>(null), averagesLoading = ref(false)
  const sleepCount = ref(14), sleepRecords = ref(new Map<string, SleepRecord | null>()), sleepErrors = ref(new Set<string>())
  const ready = ref(false)
  const from = computed(() => today.value ? rangeStart(today.value, period.value, history.value, weight.value?.points) : '')
  const days = computed(() => history.value.filter(day => day.date >= from.value && day.date <= today.value))
  const sleepDays = computed(() => newestSleepFirst(days.value))
  const visibleSleep = computed(() => sleepDays.value.slice(0, sleepCount.value))
  let generation = 0, weightGeneration = 0, statsGeneration = 0, sleepGeneration = 0, disposed = false
  let sleepFlight: Promise<void> | undefined
  let loadedFrom = '', loadedToday = '', weightLoaded = false
  const requestedFrom = () => shiftDay(today.value, period.value === 'all' ? -399 : 1 - Number(period.value))
  async function loadHistory() {
    if (!today.value) return
    const date = today.value, start = requestedFrom()
    const id = ++generation
    error.value = ''
    if (loadedToday === date && loadedFrom && start >= loadedFrom) {
      loading.value = false; ready.value = true
      return
    }
    ready.value = false; loading.value = true
    try {
      const rows = await overviewRepository.days(start, date)
      if (disposed || id !== generation || date !== today.value) return
      history.value = rows
      loadedFrom = start; loadedToday = date
      ready.value = true
    } catch (cause) {
      if (!disposed && id === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить графики.'
    } finally { if (!disposed && id === generation) loading.value = false }
  }
  async function loadWeight() {
    if (!today.value || weightLoaded || weightLoading.value) return
    const date = today.value, id = ++weightGeneration
    weightLoading.value = true; weightError.value = ''
    try {
      const result = await overviewRepository.weight(shiftDay(date, -399), date)
      if (disposed || id !== weightGeneration || date !== today.value) return
      weight.value = result; weightLoaded = true
    } catch {
      if (!disposed && id === weightGeneration) weightError.value = 'Не удалось загрузить вес.'
    } finally { if (!disposed && id === weightGeneration) weightLoading.value = false }
  }
  async function load() { await Promise.all([loadHistory(), loadWeight()]) }
  async function loadAverages() {
    const id = ++statsGeneration
    averages.value = null; averagesError.value = ''
    if (!ready.value || !from.value) { averagesLoading.value = false; return }
    averagesLoading.value = true
    try {
      const result = await overviewRepository.averages(from.value, today.value)
      if (!disposed && id === statsGeneration) averages.value = result
    } catch { if (!disposed && id === statsGeneration) averagesError.value = 'Средние временно недоступны.' }
    finally { if (!disposed && id === statsGeneration) averagesLoading.value = false }
  }
  async function loadSleep() {
    const id = ++sleepGeneration
    if (!ready.value) return
    // One batch at a time; expanding while a request is pending waits for
    // its cached results before requesting the remaining visible dates.
    if (sleepFlight) await sleepFlight
    if (disposed || id !== sleepGeneration || !ready.value) return
    const date = today.value
    const missing = visibleSleep.value.filter(day => !sleepRecords.value.has(day.date))
    for (const day of missing) {
      if (day.bedLocal == null && day.wakeLocal == null) sleepRecords.value.set(day.date, null)
    }
    const dates = missing.filter(day => !sleepRecords.value.has(day.date)).map(day => day.date).sort()
    const first = dates[0], last = dates[dates.length - 1]
    if (!first || !last) return
    const request = overviewRepository.sleep(first, last).then(records => {
      if (disposed || id !== sleepGeneration || date !== today.value) return
      for (const day of dates) {
        sleepRecords.value.set(day, records.get(day) ?? null)
        sleepErrors.value.delete(day)
      }
    }).catch(() => {
      if (!disposed && id===sleepGeneration && date === today.value) for (const day of dates) sleepErrors.value.add(day)
    }).finally(() => {
      if (sleepFlight === request) sleepFlight = undefined
    })
    sleepFlight = request
    await request
  }
  function toggle(line: OverviewMetric) { selected.value = selected.value.includes(line) ? selected.value.filter(value => value !== line) : [...selected.value, line] }
  watch(selected, value => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Choice works without storage. */ } })
  watch(today, () => {
    generation++; weightGeneration++; statsGeneration++; sleepGeneration++
    loadedFrom = ''; loadedToday = ''; weightLoaded = false
    history.value = []; weight.value = null; ready.value = false
    loading.value = false; weightLoading.value = false; error.value = ''; weightError.value = ''
    sleepFlight = undefined; sleepRecords.value.clear(); sleepErrors.value.clear()
    void load()
  }, { immediate: true })
  watch(sleepRevision,()=>{
    generation++;statsGeneration++;sleepGeneration++;loadedFrom='';loadedToday='';ready.value=false
    sleepRecords.value.clear();sleepErrors.value.clear();void loadHistory()
  })
  watch(period, () => { void loadHistory() })
  watch([from, ready], () => { sleepCount.value = 14; void loadAverages() })
  watch([visibleSleep, ready], () => { void loadSleep() })
  onBeforeUnmount(() => { disposed = true; generation++; weightGeneration++; statsGeneration++; sleepGeneration++ })
  return { history, weight, period, selected, loading, weightLoading, error, weightError, averagesError, averages, averagesLoading, days, from, sleepDays, visibleSleep, sleepRecords, sleepErrors, sleepCount, load, loadHistory, loadWeight, loadSleep, toggle }
}
