import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  authRepository,
  todayRepository,
  writeService,
  BackendPendingError,
  type Comparison,
  type ComparePeriod,
  type JsonValue,
  type TodaySnapshot,
  type Task,
  type RunningTask,
  type WriteOperation,
} from '@/api'
import { shiftIsoDate as shiftDate } from '@/shared'
import { hasSavedHealth, useHealthDraft } from './useHealthDraft'
export function useToday(requestedDate?: () => string | undefined) {
  const snapshot = ref<TodaySnapshot | null>(null),
    comparison = ref<Comparison | null>(null),
    period = ref<ComparePeriod>('week')
  const selectedDate = ref(''),
    userId = ref(''),
    error = ref(''),
    backendPending = ref(false),
    loading = ref(true),
    saving = ref(0),
    pending = ref(false),
    expanded = ref(true),
    timersReady = ref(false)
  const healthDraft = useHealthDraft(snapshot, userId, write, pending)
  const health = healthDraft.health
  const taskOverrides = reactive(new Map<string, Partial<Task>>())
  const taskRevisions = new Map<string, number>()
  const displayTasks = computed(() =>
    (snapshot.value?.tasks ?? []).map((task) => ({ ...task, ...taskOverrides.get(task.id) })),
  )
  const runningTasks = ref<RunningTask[]>([])
  const activeTimer = computed(() => {
    const all = new Map(runningTasks.value.map((task) => [task.id, task]))
    for (const task of [...(snapshot.value?.tasks ?? []), ...(snapshot.value?.inbox ?? [])]) {
      if (task.timerStartedAt && !task.doneAt && !all.has(task.id))
        all.set(task.id, { ...task, date: snapshot.value?.date ?? null })
    }
    for (const [id, override] of taskOverrides) {
      if (override.timerStartedAt === null || override.doneAt) all.delete(id)
      else if (override.timerStartedAt) {
        const current = snapshot.value?.tasks.find((task) => task.id === id)
        const original =
          all.get(id) ?? (current ? { ...current, date: selectedDate.value } : undefined)
        if (original) all.set(id, { ...original, ...override })
      }
    }
    return [...all.values()].find((task) => task.timerStartedAt && !task.doneAt) ?? null
  })
  const entryOverrides = reactive(new Map<string, { bool?: boolean; number?: number }>())
  let generation = 0,
    compareGeneration = 0,
    interval: ReturnType<typeof globalThis.setInterval> | undefined,
    disposed = false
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
  async function load(date?: string, initial = false) {
    const id = ++generation
    compareGeneration++
    if (initial) loading.value = true
    try {
      const [data, active] = await Promise.all([
        todayRepository.load(date),
        todayRepository.runningTasks(),
      ])
      if (disposed || id !== generation) return
      if (data.date > data.today) return await load(undefined, initial)
      snapshot.value = data
      runningTasks.value = active
      timersReady.value = true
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
  async function write(
    kind: string,
    body: Record<string, JsonValue | undefined>,
    date = selectedDate.value,
  ): Promise<boolean> {
    if (!date || !userId.value) return false
    const startedGeneration = generation
    saving.value++
    error.value = ''
    const op: WriteOperation = {
      id: crypto.randomUUID(),
      userId: userId.value,
      date,
      kind,
      body,
      eventAt: new Date().toISOString(),
      module: 'today-v1a',
    }
    try {
      const result = await writeService.submit(op)
      pending.value = result.pending
      if (!result.pending && selectedDate.value === date && generation === startedGeneration) await load(date)
      return !result.pending
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return false
    } finally {
      saving.value--
    }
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
    await load(next, true)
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
  async function taskCommand(
    id: string,
    command: string,
    done?: boolean,
    date = selectedDate.value,
  ) {
    if (command === 'task_start' && (!timersReady.value || activeTimer.value)) return

    const revision = (taskRevisions.get(id) ?? 0) + 1
    taskRevisions.set(id, revision)
    const local = { ...taskOverrides.get(id) }
    if (command === 'task_start')
      local.timerStartedAt = local.timerStartedAt ?? new Date().toISOString()
    if (command === 'task_stop' || command === 'task_delete') local.timerStartedAt = null
    if (command === 'task_done') {
      local.doneAt = done ? new Date().toISOString() : null
      local.timerStartedAt = null
    }
    taskOverrides.set(id, local)
    const saved = await write(command, { id, ...(done == null ? {} : { done }) }, date)
    if (saved && (command === 'task_stop' || command === 'task_done' || command === 'task_delete'))
      runningTasks.value = runningTasks.value.filter((task) => task.id !== id)
    if (saved && date !== selectedDate.value && !loading.value) await load(selectedDate.value)
    if (taskRevisions.get(id) === revision && (saved || !pending.value)) taskOverrides.delete(id)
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
          taskOverrides.clear()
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
    displayTasks,
    activeTimer,
    timersReady,
    taskCommand,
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
