import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { authRepository, trackerDashboardRepository, todayRepository, writeService, type Discipline, type JsonValue, type Tracker, type TrackerCell, type TrackerStats, type TodaySnapshot } from '@/api'
import { gridRange } from './trackerDashboardPresentation'
import { shiftIsoDate as dateShift } from '@/shared'
export function useTrackerDashboard() {
  const userId = ref(''), today = ref(''), period = ref<7 | 30>(7), loading = ref(true), error = ref(''), pending = ref(false), busy = ref(false)
  const discipline = shallowRef<Discipline | null>(null), trackers = shallowRef<TrackerStats[]>([]), metadata = shallowRef<Tracker[]>([]), current = shallowRef<TodaySnapshot | null>(null)
  const grids = ref(new Map<string, TrackerCell[]>()), gridErrors = ref(new Set<string>())
  const range = computed(() => today.value ? gridRange(today.value) : null)
  let generation = 0, disposed = false, interval: ReturnType<typeof globalThis.setInterval> | undefined
  async function loadGrid(tracker: string) {
    const dates = range.value
    if (!dates) return
    try {
      const rows = await trackerDashboardRepository.grid(tracker, dates.from, dates.to)
      if (!disposed) { grids.value.set(tracker, rows); gridErrors.value.delete(tracker) }
    } catch { if (!disposed) gridErrors.value.add(tracker) }
  }
  async function refresh() {
    if (!today.value) return
    const id = ++generation
    loading.value = true; error.value = ''
    try {
      const [score, rows] = await Promise.all([trackerDashboardRepository.discipline(period.value), trackerDashboardRepository.stats(dateShift(today.value, 1 - period.value), today.value)])
      if (disposed || id !== generation) return
      discipline.value = score; trackers.value = rows
      for (let i = 0; i < rows.length; i += 3) {
        if (disposed || id !== generation) return
        await Promise.all(rows.slice(i, i + 3).filter(row => !grids.value.has(row.id)).map(row => loadGrid(row.id)))
      }
    } catch (cause) { if (!disposed && id === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить трекеры.' }
    finally { if (!disposed && id === generation) loading.value = false }
  }
  async function initialize() {
    loading.value = true
    try {
      const session = await authRepository.session()
      if (disposed) return
      if (!session) { error.value = 'Войдите заново, чтобы открыть трекеры.'; loading.value = false; return }
      userId.value = session.userId
      const queue = await writeService.flush(session.userId); pending.value = queue.pending
      const [snapshot, all] = await Promise.all([todayRepository.load(), todayRepository.trackers()])
      if (disposed) return
      current.value = snapshot; today.value = snapshot.today; metadata.value = all
      await refresh()
      if (queue.errors.size && !disposed) error.value = 'Часть отметок отклонена. Проверьте «Ещё → Неотправленные записи».'
    } catch (cause) { if (!disposed) { error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить трекеры.'; loading.value = false } }
  }
  const locked = (tracker: string, date: string) => date === today.value && current.value?.trackers.some(t => t.id === tracker && t.group === 'pills' && !t.available) === true
  async function write(tracker: TrackerStats, cell: TrackerCell, value: boolean | number | null) {
    if (busy.value || !userId.value || cell.date > today.value || !cell.due || locked(tracker.id, cell.date)) return false
    if (value == null && !cell.entryId) { error.value = 'Обновите сетку, чтобы снять эту отметку.'; return false }
    busy.value = true; error.value = ''
    const body: Record<string, JsonValue | undefined> = { tracker_id: tracker.id, note: cell.note,
      ...(typeof value === 'boolean' ? { value_bool: value } : value == null ? { id: cell.entryId } : { value_num: value }) }
    try {
      const result = await writeService.submit({ id: crypto.randomUUID(), userId: userId.value, date: cell.date, kind: value == null ? 'entry_clear' : 'entry', body, eventAt: new Date().toISOString(), module: 'today-v1a' })
      if (disposed) return false
      pending.value = result.pending
      if (!result.pending) { await loadGrid(tracker.id); await refresh() }
      return !result.pending
    } catch (cause) { if (!disposed) error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить отметку.'; return false }
    finally { if (!disposed) busy.value = false }
  }
  async function reconnect() { if (busy.value) return; grids.value.clear(); await initialize() }
  async function updateClock() {
    if (busy.value || globalThis.document.visibilityState !== 'visible') return
    try {
      const snapshot = await todayRepository.load()
      if (disposed) return
      current.value = snapshot
      if (today.value !== snapshot.today) { today.value = snapshot.today; grids.value.clear(); await refresh() }
    } catch { /* Keep loaded data; explicit Retry reports connection errors. */ }
  }
  watch(period, () => { void refresh() })
  onMounted(() => { void initialize(); globalThis.addEventListener('online', reconnect); interval = globalThis.setInterval(() => { void updateClock() }, 60000) })
  onBeforeUnmount(() => { disposed = true; generation++; if (interval) globalThis.clearInterval(interval); globalThis.removeEventListener('online', reconnect) })
  return { today, userId, period, loading, error, pending, busy, discipline, trackers, metadata, grids, gridErrors, range, refresh, loadGrid, write, locked, reconnect }
}
