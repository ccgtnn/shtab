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
  type WriteOperation,
} from '@/api'
import { draftsFor } from '@/shared'
import { shiftDate } from './presentation'
const isBody = (v: unknown): v is Record<string, JsonValue> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
export function useToday() {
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
    expanded = ref(true)
  const health = reactive({
    bedMinute: 1380,
    wakeMinute: 1920,
    mood: 5,
    energy: 5,
    wellbeing: 5,
    efficiency: 5,
    note: '',
  })
  const taskOverrides = reactive(new Map<string, Partial<Task>>())
  const taskRevisions = new Map<string, number>()
  const displayTasks = computed(() =>
    (snapshot.value?.tasks ?? []).map((task) => ({ ...task, ...taskOverrides.get(task.id) })),
  )
  const entryOverrides = reactive(new Map<string, { bool?: boolean; number?: number }>())
  const timers = new Map<string, ReturnType<typeof globalThis.setTimeout>>(),
    revisions = new Map<string, number>(),
    scheduled = new Map<string, () => Promise<void>>()
  const scheduledCount = ref(0)
  let generation = 0,
    compareGeneration = 0,
    interval: ReturnType<typeof globalThis.setInterval> | undefined,
    disposed = false
  const status = computed(() =>
    backendPending.value
      ? 'pending'
      : error.value
        ? 'error'
        : saving.value || scheduledCount.value > 0
          ? 'saving'
          : pending.value
            ? 'offline'
            : 'saved',
  )
  const key = (date: string, kind: string) => `today:${date}:${kind}`
  function hydrate(data: TodaySnapshot) {
    const sleep = userId.value
      ? draftsFor(userId.value).read(key(data.date, 'sleep'), isBody)
      : null
    const day = userId.value ? draftsFor(userId.value).read(key(data.date, 'day'), isBody) : null
    const values = data.day
    health.bedMinute =
      typeof sleep?.bed_minute === 'number' ? sleep.bed_minute : (data.sleep?.bedMinute ?? 1380)
    health.wakeMinute =
      typeof sleep?.wake_minute === 'number' ? sleep.wake_minute : (data.sleep?.wakeMinute ?? 1920)
    for (const field of ['mood', 'energy', 'wellbeing', 'efficiency'] as const)
      health[field] =
        typeof day?.[field] === 'number' ? (day[field] as number) : (values?.[field] ?? 5)
    health.note =
      typeof day?.wellbeing_note === 'string' ? day.wellbeing_note : (values?.note ?? '')
  }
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
    if (initial) loading.value = true
    try {
      const data = await todayRepository.load(date)
      if (disposed || id !== generation) return
      snapshot.value = data
      selectedDate.value = data.date
      backendPending.value = false
      error.value = ''
      hydrate(data)
      if (initial)
        expanded.value =
          data.date !== data.today ||
          !data.sleep ||
          data.sleep.duration == null ||
          (data.ratingsAvailable && !data.day)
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
      if (!result.pending && selectedDate.value === date) await load(date)
      return !result.pending
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return false
    } finally {
      saving.value--
    }
  }
  function schedule(kind: 'sleep' | 'day') {
    const date = selectedDate.value
    if (!date || !userId.value) return
    const body =
      kind === 'sleep'
        ? { bed_minute: health.bedMinute, wake_minute: health.wakeMinute }
        : {
            mood: health.mood,
            energy: health.energy,
            wellbeing: health.wellbeing,
            efficiency: health.efficiency,
            wellbeing_note: health.note,
          }
    const draftKey = key(date, kind),
      revision = (revisions.get(draftKey) ?? 0) + 1
    revisions.set(draftKey, revision)
    draftsFor(userId.value).save(draftKey, body)
    const old = timers.get(draftKey)
    if (old) globalThis.clearTimeout(old)
    const save = async () => {
      timers.delete(draftKey)
      scheduled.delete(draftKey)
      scheduledCount.value = timers.size
      const saved = await write(kind, body, date)
      if (saved && revisions.get(draftKey) === revision) {
        draftsFor(userId.value).remove(draftKey)
        if (snapshot.value?.date === date) hydrate(snapshot.value)
      }
    }
    scheduled.set(draftKey, save)
    timers.set(
      draftKey,
      globalThis.setTimeout(() => {
        void save()
      }, 1000),
    )
    scheduledCount.value = timers.size
  }
  async function flushForms() {
    const saves = [...scheduled.entries()]
    for (const [k] of saves) {
      globalThis.clearTimeout(timers.get(k))
      timers.delete(k)
    }
    scheduledCount.value = timers.size
    for (const [, save] of saves) await save()
  }
  async function saveHealth() {
    schedule('sleep')
    if (snapshot.value?.ratingsAvailable) schedule('day')
    await flushForms()
    if (!error.value && !pending.value) expanded.value = false
  }
  async function saveWellbeing() {
    schedule('day')
    await flushForms()
  }
  async function navigate(amount: number) {
    if (!snapshot.value) return
    const next = shiftDate(selectedDate.value, amount)
    if (next > snapshot.value.today) return
    await flushForms()
    entryOverrides.clear()
    await load(next, true)
  }
  async function taskCommand(id: string, command: string, done?: boolean) {
    const revision = (taskRevisions.get(id) ?? 0) + 1
    taskRevisions.set(id, revision)
    const local = { ...taskOverrides.get(id) }
    if (command === 'task_start')
      local.timerStartedAt = local.timerStartedAt ?? new Date().toISOString()
    if (command === 'task_stop') local.timerStartedAt = null
    if (command === 'task_done') {
      local.doneAt = done ? new Date().toISOString() : null
      local.timerStartedAt = null
    }
    taskOverrides.set(id, local)
    const saved = await write(command, { id, ...(done == null ? {} : { done }) })
    if (taskRevisions.get(id) === revision && (saved || !pending.value)) taskOverrides.delete(id)
  }
  async function setEntry(trackerId: string, value: boolean | number) {
    entryOverrides.set(trackerId, typeof value === 'boolean' ? { bool: value } : { number: value })
    const saved = await write('entry', {
      tracker_id: trackerId,
      ...(typeof value === 'boolean' ? { value_bool: value } : { value_num: value }),
    })
    if (saved) entryOverrides.delete(trackerId)
  }
  async function reconnect() {
    if (!userId.value) return
    try {
      const result = await writeService.flush(userId.value)
      pending.value = result.pending
      if (!result.pending) {
        entryOverrides.clear()
        if (!saving.value) taskOverrides.clear()
        await load(selectedDate.value || undefined)
      }
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Черновики сохранены.'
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
      await load(undefined, true)
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Черновики сохранены.'
      if (snapshot.value) {
        for (const kind of ['sleep', 'day'] as const)
          if (draftsFor(userId.value).read(key(snapshot.value.date, kind), isBody)) schedule(kind)
      }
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
  onMounted(() => {
    void initialize()
    globalThis.addEventListener('online', retry)
    interval = globalThis.setInterval(() => {
      if (globalThis.document.visibilityState === 'visible' && !saving.value && !timers.size)
        void retry()
    }, 60000)
  })
  onBeforeUnmount(() => {
    void flushForms()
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
    entryOverrides,
    displayTasks,
    taskCommand,
    status,
    load,
    write,
    schedule,
    saveHealth,
    saveWellbeing,
    navigate,
    setEntry,
    reconnect,
    retry,
  }
}
