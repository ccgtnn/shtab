import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { overviewRepository, type OverviewDay, type OverviewMetric, type TodaySnapshot } from '@/api'
import { metrics, monthRange, shiftMonth } from './presentation'

const preferenceKey = 'shtab:overview:metric'
function savedMetric(): OverviewMetric {
  try { return metrics.find(item => item.key === localStorage.getItem(preferenceKey))?.key ?? 'efficiency' }
  catch { return 'efficiency' }
}
export function useOverview() {
  const today = ref(''), month = ref(''), metric = ref<OverviewMetric>(savedMetric())
  const days = ref<OverviewDay[]>([]), loading = ref(true), error = ref('')
  const selected = ref<string | null>(null), detail = ref<TodaySnapshot | null>(null)
  const externalOverview = ref<OverviewDay | null>(null)
  const detailLoading = ref(false), detailError = ref('')
  const byDate = computed(() => new Map(days.value.map(day => [day.date, day])))
  const selectedOverview = computed(() => selected.value ? externalOverview.value ?? byDate.value.get(selected.value) ?? null : null)
  let generation = 0, detailGeneration = 0, disposed = false
  async function loadMonth() {
    const id = ++generation
    loading.value = true; error.value = ''; days.value = []
    try {
      if (!today.value) {
        const clock = await overviewRepository.clock()
        if (disposed || id !== generation) return
        today.value = clock.today
        month.value = clock.today.slice(0, 7) + '-01'
      }
      const range = monthRange(month.value)
      const result = await overviewRepository.days(range.from, range.to)
      if (!disposed && id === generation) days.value = result
    } catch (cause) {
      if (!disposed && id === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить обзор.'
    } finally { if (!disposed && id === generation) loading.value = false }
  }
  function navigate(amount: number) {
    if (!month.value) return
    closeDay()
    month.value = shiftMonth(month.value, amount)
    void loadMonth()
  }
  async function openDay(date: string, overview?: OverviewDay) {
    if (date > today.value || (overview ? overview.date !== date : loading.value || !byDate.value.has(date))) return
    externalOverview.value = overview ?? null
    selected.value = date; detail.value = null; detailError.value = ''; detailLoading.value = true
    const id = ++detailGeneration
    try {
      const result = await overviewRepository.day(date)
      if (!disposed && id === detailGeneration) detail.value = result
    } catch (cause) {
      if (!disposed && id === detailGeneration) detailError.value = cause instanceof Error ? cause.message : 'Не удалось загрузить день.'
    } finally { if (!disposed && id === detailGeneration) detailLoading.value = false }
  }
  function closeDay() { detailGeneration++; selected.value = null; detail.value = null; externalOverview.value = null; detailError.value = ''; detailLoading.value = false }
  watch(metric, value => { try { localStorage.setItem(preferenceKey, value) } catch { /* The selection still works when storage is unavailable. */ } })
  onMounted(() => { void loadMonth() })
  onBeforeUnmount(() => { disposed = true; generation++; detailGeneration++ })
  return { today, month, metric, days, byDate, selectedOverview, loading, error, selected, detail, detailLoading, detailError, navigate, loadMonth, openDay, closeDay }
}
