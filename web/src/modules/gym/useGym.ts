import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { z } from 'zod'
import { authRepository, gymRepository, gymSnapshotSchema, GymConflictError, writeService, type GymRow, type GymSnapshot, type WriteOperation } from '@/api'
import { draftsFor, writeQueue } from '@/shared'
const draftSchema = z.object({ snapshot: gymSnapshotSchema, rows: z.array(z.object({ exercise_id: z.string(), weight_kg: z.number().nullable(), reps: z.array(z.number()) })), version: z.number().int().nonnegative(), pendingId: z.string().nullable(), failure: z.enum(['conflict', 'invalid']).nullable() })
type Draft = z.infer<typeof draftSchema>
const isDraft = (v: unknown): v is Draft => draftSchema.safeParse(v).success
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
export function useGym(requestedDate: () => string | undefined) {
  const userId = ref(''), date = ref(''), snapshot = ref<GymSnapshot | null>(null), original = ref<GymSnapshot | null>(null)
  const chartSource = ref<GymSnapshot | null>(null)
  const rows = ref<GymRow[]>([]), version = ref(0), pendingId = ref<string | null>(null), failure = ref<Draft['failure']>(null)
  const editing = ref(false), dirty = ref(false), loading = ref(true), saving = ref(false), error = ref(''), revision = ref(0), selected = ref('')
  const locked = computed(() => loading.value || saving.value || !!pendingId.value)
  const status = computed(() => saving.value ? 'сохраняю…' : pendingId.value ? 'на устройстве' : failure.value ? 'не сохранено' : dirty.value ? 'черновик' : 'сохранено')
  const snapshots = new Map<string, GymSnapshot>()
  let generation = 0, disposed = false, unsubscribe: (() => void) | undefined, authUnsubscribe: (() => void) | undefined
  const store = () => draftsFor(userId.value)
  function reset(data: GymSnapshot) {
    original.value = clone(data); version.value = data.version
    const saved = new Map(data.exercises.map(row => [row.exercise_id, row]))
    rows.value = data.catalog.filter(e => !e.archived_at || saved.has(e.id)).map(e => clone(saved.get(e.id) ?? { exercise_id: e.id, weight_kg: e.previous?.weight_kg ?? null, reps: [] }))
    pendingId.value = null; failure.value = null; dirty.value = false; editing.value = !data.exercises.length
  }
  function restore(draft: Draft) {
    original.value = clone(draft.snapshot); snapshot.value ??= clone(draft.snapshot)
    chartSource.value ??= draft.snapshot
    date.value = draft.snapshot.date; rows.value = clone(draft.rows); version.value = draft.version
    pendingId.value = draft.pendingId; failure.value = draft.failure; editing.value = true; dirty.value = true
  }
  function remember() {
    if (!original.value || !userId.value || locked.value) return
    dirty.value = true
    persist()
  }
  function persist() {
    if (!original.value || !userId.value) return
    store().save(`gym:${date.value}`, { snapshot: clone(original.value), rows: clone(rows.value), version: version.value, pendingId: pendingId.value, failure: failure.value } satisfies Draft)
    store().save('gym:last-date', date.value)
  }
  async function load(chosen?: string) {
    const token = ++generation
    const cached = chosen ? snapshots.get(chosen) ?? (snapshot.value?.date === chosen ? clone(snapshot.value) : null) : null
    loading.value = true; error.value = ''; snapshot.value = null; original.value = null; rows.value = []; pendingId.value = null; failure.value = null; dirty.value = false
    if (cached) { snapshot.value = cached; reset(cached) }
    date.value = chosen ?? ''
    const draftDate = chosen ?? store().read('gym:last-date', (v): v is string => typeof v === 'string')
    if (draftDate) {
      const draft = store().read(`gym:${draftDate}`, isDraft)
      if (draft) restore(draft)
    }
    try {
      const data = await gymRepository.load(chosen)
      if (disposed || token !== generation) return
      if (data.date > data.today) { await load(); return }
      chartSource.value = data
      date.value = data.date; snapshot.value = data; snapshots.set(data.date, clone(data))
      const draft = store().read(`gym:${data.date}`, isDraft)
      if (draft) restore(draft)
      else reset(data)
      const queued = (await writeQueue.list(userId.value)).find(w => w.module === 'gym-v1' && (w.payload as WriteOperation).date === data.date)
      if (disposed || token !== generation) return
      if (queued) pendingId.value = queued.idempotency_key
      if (!data.catalog.some(e => e.id === selected.value && !e.archived_at)) selected.value = data.catalog.find(e => !e.archived_at)?.id ?? ''
    } catch (cause) {
      if (disposed || token !== generation) return
      if (failure.value === 'conflict') snapshot.value = null
      error.value = original.value ? 'Не удалось обновить тренировку. Локальные значения доступны на устройстве.' : message(cause) + ' Для начала редактирования нужна связь.'
      selected.value ||= chartSource.value?.catalog.find(e => !e.archived_at)?.id ?? ''
    } finally { if (token === generation) loading.value = false }
  }
  function cancel() {
    if (locked.value || !snapshot.value) return
    store().remove(`gym:${date.value}`); reset(snapshot.value); error.value = ''
  }
  async function save(clear = false) {
    if (locked.value || !userId.value || !original.value || failure.value === 'conflict') return
    const active = rows.value.filter(row => row.reps.length)
    const catalog = new Map(original.value.catalog.map(exercise => [exercise.id, exercise]))
    if (!clear) {
      if (!active.length || active.length > 50) {
        error.value = active.length ? 'Можно сохранить до 50 упражнений.' : 'Добавьте хотя бы один подход к любому упражнению.'
        return
      }
      for (const row of active) {
        const exercise = catalog.get(row.exercise_id)
        const name = exercise?.name ?? row.exercise_id
        const weight = row.weight_kg
        if (row.reps.length > 50 || row.reps.some(n => !Number.isInteger(n) || n < 1 || n > 999)) {
          error.value = `${name}: до 50 подходов, повторы — целое число от 1 до 999.`
          return
        }
        if (exercise?.kind === 'weighted' && (weight == null || !Number.isFinite(weight) || weight < .01 || weight > 1000 || Math.abs(weight * 100 - Math.round(weight * 100)) > 1e-7)) {
          error.value = `${name}: укажите вес от 0,01 до 1000 кг с точностью до сотых.`
          return
        }
      }
    }
    const op: WriteOperation = { id: crypto.randomUUID(), userId: userId.value, date: date.value, eventAt: new Date().toISOString(), module: 'gym-v1', kind: clear ? 'clear_workout' : 'save_workout', body: { expected_version: version.value, ...(!clear ? { exercises: clone(active).map(r => ({ exercise_id: r.exercise_id, reps: r.reps, weight_kg: catalog.get(r.exercise_id)?.kind === 'bodyweight' ? null : r.weight_kg })) } : {}) } }
    pendingId.value = op.id; failure.value = null; dirty.value = true; persist(); saving.value = true; error.value = ''
    let saveError = ''
    try { await writeService.submit(op) }
    catch (cause) {
      // Failure before enqueue must leave an editable draft; a network failure stays queued.
      const queued = await writeQueue.list(userId.value).catch(() => null)
      if (disposed) return
      if (queued && queued.some(w => w.idempotency_key === op.id)) pendingId.value = op.id
      else {
        const stored = store().read(`gym:${op.date}`, isDraft)
        failure.value = stored?.failure ?? (cause instanceof GymConflictError ? 'conflict' : null)
        pendingId.value = null; persist()
      }
      saveError = message(cause); error.value = saveError
    } finally {
      saving.value = false
      if (!disposed && date.value === op.date) {
        if (!saveError) await load(op.date)
        else if (failure.value === 'conflict') {
          snapshot.value = null
          try { snapshot.value = await gymRepository.load(op.date) } catch { /* Keep the local draft; comparison needs a connection. */ }
        }
        if (saveError) error.value = saveError
      }
    }
  }
  async function rebase() {
    if (!original.value || locked.value) return
    try {
      const data = await gymRepository.load(date.value)
      if (disposed || data.date !== date.value) return
      snapshot.value = data; original.value = clone(data); version.value = data.version; failure.value = null; error.value = ''; persist()
    } catch (cause) { error.value = message(cause) }
  }
  async function flush() {
    if (!userId.value) return
    try { await writeService.flush(userId.value); if (!disposed && !saving.value) await load(date.value || requestedDate()) }
    catch (cause) { if (!disposed) error.value = message(cause) }
  }
  onMounted(async () => {
    try {
      const session = await authRepository.session()
      if (disposed || !session) return
      userId.value = session.userId
      authUnsubscribe = authRepository.onChange(next => {
        if (next?.userId !== userId.value) { generation++; snapshot.value = null; original.value = null; chartSource.value = null; rows.value = []; userId.value = ''; disposed = true }
      })
      unsubscribe = writeService.subscribe(op => {
        if (!disposed && op.module === 'gym-v1' && op.userId === userId.value) {
          revision.value++
          if (!saving.value && op.date === date.value) void load(date.value)
        }
      })
      await load(requestedDate())
      if (!disposed && (await writeQueue.list(userId.value)).some(w => w.module === 'gym-v1')) void flush()
    } catch (cause) { error.value = message(cause); loading.value = false }
  })
  globalThis.addEventListener('online', flush)
  onBeforeUnmount(() => { disposed = true; generation++; unsubscribe?.(); authUnsubscribe?.(); globalThis.removeEventListener('online', flush) })
  watch(requestedDate, chosen => { if (userId.value && !saving.value) void load(chosen) })
  return { date, snapshot, original, chartSource, rows, version, pendingId, failure, editing, dirty, loading, saving, error, revision, selected, locked, status, remember, load, cancel, save, rebase, flush }
}
export function message(cause: unknown) { return cause instanceof Error ? cause.message : 'Не удалось загрузить тренировки.' }
