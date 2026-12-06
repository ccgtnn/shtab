import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  authRepository,
  todayRepository,
  gameStatusRepository,
  type GameStatus,
  writeService,
  BackendPendingError,
  type Comparison,
  type ComparePeriod,
  type JsonValue,
  type TodaySnapshot,
  type WriteOperation,
} from '@/api'
import { shiftIsoDate as shiftDate } from '@/shared'
import { hasSavedHealth, useHealthDraft } from './useHealthDraft'
import { useTodayTasks } from './useTodayTasks'
export function useToday(requestedDate?: () => string | undefined) {
  const snapshot = ref<TodaySnapshot | null>(null),
    comparison = ref<Comparison | null>(null),
    period = ref<ComparePeriod>('week')
  const gameStatus=ref<GameStatus|null>(null)
  const selectedDate = ref(''),
    userId = ref(''),
    error = ref(''),
    backendPending = ref(false),
    loading = ref(true),
    saving = ref(0),
    pending = ref(false),
    expanded = ref(true)
  const healthDraft = useHealthDraft(snapshot, userId, write, pending)
  const health = healthDraft.health
  const tasks = useTodayTasks({ snapshot, selectedDate, pending, write })
  const entryOverrides = reactive(new Map<string, { bool?: boolean; number?: number }>())
  const inboxRemovals = reactive(new Map<string, 'undo' | 'sending' | 'queued'>())
  const inboxTimers = new Map<string, ReturnType<typeof globalThis.setTimeout>>()
  const inbox = computed(() => (snapshot.value?.inbox ?? []).filter(task => !inboxRemovals.has(task.id)))
  const inboxUndo = computed(() => (snapshot.value?.inbox ?? []).filter(task => inboxRemovals.get(task.id) === 'undo'))
  let generation = 0,
    compareGeneration = 0,
    interval: ReturnType<typeof globalThis.setInterval> | undefined,
    disposed = false
  let navigationLoad: Promise<void> | undefined
  let refreshTail = Promise.resolve()
  const status = computed(() =>
    backendPending.value
      ? 'pending'
      : saving.value || healthDraft.saving.value
        ? 'saving'
        : healthDraft.dirty.value
          ? 'draft'
          : error.value
            ? 'error'
            : pending.value
              ? 'offline'
              : 'saved',
  )
  async function compare() {
    if (!snapshot.value) return
    const id = ++compareGeneration,
      date = selectedDate.value,
      chosen = period.value
    try {
      const result = await todayRepository.compare(date, chosen)
      if (!disposed && id === compareGeneration) comparison.value = result
    } catch {
      if (id === compareGeneration) comparison.value = null
    }
  }
  async function loadGameStatus(id:number) {
    try {
      const result=await gameStatusRepository.load(userId.value)
      if(!disposed&&id===generation)gameStatus.value=result
    }catch{
      if(!disposed&&id===generation)gameStatus.value=null
    }
  }
  async function load(date?: string, initial = false) {
    const id = ++generation
    compareGeneration++
    if (initial) loading.value = true
    void loadGameStatus(id)
    try {
      const [data, active] = await Promise.all([
        todayRepository.load(date),
        todayRepository.runningTasks(),
      ])
      if (disposed || id !== generation) return
      if (data.date > data.today) return await load(undefined, initial)
      snapshot.value = data
      for (const [id, state] of inboxRemovals) {
        if (state === 'queued' && (!pending.value || !data.inbox.some(task => task.id === id))) inboxRemovals.delete(id)
      }
      tasks.hydrate(active)
      selectedDate.value = data.date
      backendPending.value = false
      error.value = ''
      healthDraft.hydrate(data)
      if (initial) expanded.value = !hasSavedHealth(data)
      void compare()
    } catch (cause) {
      if (disposed || id !== generation) return
      backendPending.value = cause instanceof BackendPendingError
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить день.'
    } finally {
      if (id === generation) loading.value = false
    }
  }
  function refreshAfterWrite(): Promise<void> {
    // A later successful write must get a fresh snapshot even when an earlier
    // write has already started loading one. Never replace a date navigation.
    const refresh = refreshTail.then(async () => {
      while (navigationLoad) await navigationLoad
      if (!disposed && selectedDate.value) await load(selectedDate.value)
    })
    refreshTail = refresh
    return refresh
  }
  function operation(kind: string, body: Record<string, JsonValue | undefined>, date: string): WriteOperation {
    return {
      id: crypto.randomUUID(),
      userId: userId.value,
      date,
      kind,
      body,
      eventAt: new Date().toISOString(),
      module: 'today-v1a',
    }
  }
  async function write(
    kind: string,
    body: Record<string, JsonValue | undefined>,
    date = selectedDate.value,
  ): Promise<boolean> {
    if (disposed || !date || !userId.value) return false
    return submit(operation(kind, body, date))
  }
  async function submit(op: WriteOperation): Promise<boolean> {
    saving.value++
    error.value = ''
    try {
      const result = await writeService.submit(op)
      if (disposed) return !result.pending
      pending.value = result.pending
      if (!result.pending) await refreshAfterWrite()
      return !result.pending
    } catch (cause) {
      if (!disposed) error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return false
    } finally {
      saving.value--
    }
  }
  function removeInbox(id: string) {
    if (disposed || !selectedDate.value || !userId.value || !inbox.value.some(task => task.id === id)) return
    const op = operation('task_delete', { id }, selectedDate.value)
    inboxRemovals.set(id, 'undo')
    inboxTimers.set(id, globalThis.setTimeout(async () => {
      inboxTimers.delete(id)
      inboxRemovals.set(id, 'sending')
      // Closing the sheet does not cancel the timer. After route exit, check
      // the original account again before handing the operation to the queue.
      if (disposed) {
        try {
          if ((await authRepository.session())?.userId === op.userId) await submit(op)
        } catch { /* No active view or verified session. */ }
        return
      }
      const saved = await submit(op)
      if (!saved && pending.value && !error.value) inboxRemovals.set(id, 'queued')
      else inboxRemovals.delete(id)
    }, 4000))
  }
  function undoInboxRemoval(id: string) {
    const timer = inboxTimers.get(id)
    if (timer === undefined) return
    globalThis.clearTimeout(timer)
    inboxTimers.delete(id)
    inboxRemovals.delete(id)
  }
  async function saveHealth() {
    if (healthDraft.saving.value) return
    const date = selectedDate.value
    const result = await healthDraft.save()
    if (result.message) error.value = result.message
    if (!result.ok && !error.value && !pending.value)
      error.value = 'Часть изменений не сохранена. Черновик сохранён.'
    if (
      date === selectedDate.value &&
      result.ok &&
      !healthDraft.dirty.value &&
      !error.value &&
      !pending.value
    )
      expanded.value = false
  }
  async function selectDate(next: string) {
    if (!snapshot.value || loading.value || next > snapshot.value.today) return
    entryOverrides.clear()
    const request = load(next, true)
    navigationLoad = request
    try { await request }
    finally { if (navigationLoad === request) navigationLoad = undefined }
  }
  function cancelHealth() {
    if (healthDraft.saving.value || !snapshot.value) return
    healthDraft.discard()
    expanded.value = !hasSavedHealth(snapshot.value)
    error.value = ''
  }
  async function navigate(amount: number) {
    if (selectedDate.value) await selectDate(shiftDate(selectedDate.value, amount))
  }
  async function setEntry(trackerId: string, value: boolean | number) {
    entryOverrides.set(trackerId, typeof value === 'boolean' ? { bool: value } : { number: value })
    const override = entryOverrides.get(trackerId)
    const saved = await write('entry', {
      tracker_id: trackerId,
      ...(typeof value === 'boolean' ? { value_bool: value } : { value_num: value }),
    })
    if (saved && entryOverrides.get(trackerId) === override) entryOverrides.delete(trackerId)
  }
  async function reconnect() {
    if (!userId.value) return
    try {
      const result = await writeService.flush(userId.value)
      pending.value = result.pending
      if (!result.pending) {
        if (!saving.value && !loading.value) {
          entryOverrides.clear()
          tasks.clearOverrides()
          await load(selectedDate.value || undefined)
        }
      }
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Проверьте «Ещё → Неотправленные записи».'
    } catch {
      pending.value = true
    }
  }
  async function initialize() {
    try {
      const session = await authRepository.session()
      if (!session) return
      userId.value = session.userId
      const result = await writeService.flush(userId.value)
      pending.value = result.pending
      await load(requestedDate?.(), true)
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Проверьте «Ещё → Неотправленные записи».'
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить день.'
      loading.value = false
    }
  }
  async function retry() {
    if (!userId.value) await initialize()
    else await reconnect()
  }
  watch(period, compare)
  if (requestedDate) watch(requestedDate, date => {
    if (date && snapshot.value && date !== selectedDate.value) void selectDate(date)
  })
  onMounted(() => {
    void initialize()
    globalThis.addEventListener('online', retry)
    interval = globalThis.setInterval(() => {
      if (
        globalThis.document.visibilityState === 'visible' &&
        !saving.value &&
        !healthDraft.saving.value
      )
        void retry()
    }, 60000)
  })
  onBeforeUnmount(() => {
    disposed = true
    generation++
    compareGeneration++
    if (interval) globalThis.clearInterval(interval)
    globalThis.removeEventListener('online', retry)
  })
  return {
    snapshot,
    gameStatus,
    comparison,
    period,
    selectedDate,
    userId,
    error,
    backendPending,
    loading,
    saving,
    pending,
    expanded,
    health,
    healthDirty: healthDraft.dirty,
    healthSaving: healthDraft.saving,
    symptomDraft: healthDraft.symptoms,
    rememberHealth: healthDraft.remember,
    rememberSymptom: healthDraft.rememberSymptom,
    entryOverrides,
    inbox,
    inboxUndo,
    removeInbox,
    undoInboxRemoval,
    displayTasks: tasks.displayTasks,
    activeTimer: tasks.activeTimer,
    timersReady: tasks.timersReady,
    taskCommand: tasks.taskCommand,
    status,
    load,
    write,
    saveHealth,
    cancelHealth,
    navigate,
    selectDate,
    setEntry,
    reconnect,
    retry,
  }
}
