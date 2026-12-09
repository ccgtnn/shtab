import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { authRepository, bodyweightRepository, writeService, type BodyweightDay } from '@/api'
import { draftsFor, shiftIsoDate, writeQueue } from '@/shared'
export const bodyweightKinds = [{ id: 'pushups', name: 'Отжимания' }, { id: 'squats', name: 'Приседания' }] as const
type Totals = Record<string, number>
type State = { date: string; week: string; month: string; rows: BodyweightDay; weeks: Totals; months: Totals }
const validDay = (value: unknown): value is BodyweightDay => Array.isArray(value) && value.every(row => row && ['pushups','squats'].includes(row.kind) && Number.isInteger(row.reps) && Number.isInteger(row.legacy))
const validTotals = (value: unknown): value is Totals => !!value && typeof value === 'object' && Object.values(value).every(n => typeof n === 'number' && Number.isFinite(n))
export function useBodyweight(requestedDate: () => string, today: () => string) {
  const state = ref<State | null>(null), values = ref<Totals>({}), busy = ref(false), pending = ref(false), error = ref('')
  let userId = '', generation = 0, disposed = false, refreshRequested = false
  let cooldown: ReturnType<typeof globalThis.setTimeout> | undefined
  const store = () => draftsFor(userId)
  function persist(current: State) {
    store().save(`gym-bodyweight:day:${current.date}`, current.rows)
    store().save(`gym-bodyweight:week:${current.week}`, current.weeks)
    store().save(`gym-bodyweight:month:${current.month}`, current.months)
  }
  async function load() {
    const token = ++generation, date = requestedDate()
    const week = shiftIsoDate(date, -(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7), month = date.slice(0,7) + '-01'
    error.value = ''; state.value = null
    try {
      const session = await authRepository.session()
      if (disposed || token !== generation || !session) return
      userId = session.userId
      for (const kind of bodyweightKinds) {
        const last = store().read(`gym-bodyweight:last:${kind.id}`, (v): v is number => Number.isInteger(v) && Number(v) > 0)
        values.value[kind.id] = Math.min(last ?? 20, 20)
      }
      const rows = store().read(`gym-bodyweight:day:${date}`, validDay)
      const weeks = store().read(`gym-bodyweight:week:${week}`, validTotals) ?? {}
      const months = store().read(`gym-bodyweight:month:${month}`, validTotals) ?? {}
      if (rows) state.value = { date, week, month, rows, weeks, months }
      pending.value = (await writeQueue.list(userId)).some(op => op.module === 'gym-bodyweight')
      // Cached figures already contain local writes. Resolve the queue before replacing them.
      const flushed = await writeService.flush(userId)
      if (disposed || token !== generation) return
      if (flushed.pending) { pending.value = true; return }
      const [day, totals] = await Promise.all([
        bodyweightRepository.day(date),
        Promise.all(bodyweightKinds.flatMap(kind => [bodyweightRepository.history(kind.id, 'week', week, week), bodyweightRepository.history(kind.id, 'month', month, month)])),
      ])
      if (disposed || token !== generation) return
      const current: State = {date, week, month, rows: day, weeks: {}, months: {}}
      bodyweightKinds.forEach((kind, i) => {
        current.weeks[kind.id] = totals[i * 2]!.total
        current.months[kind.id] = totals[i * 2 + 1]!.total
      })
      state.value = current; pending.value = false; persist(current)
    } catch { if (!disposed && token === generation) error.value = 'Не удалось обновить записи.' }
  }
  async function save(kind: string, mode: 'add' | 'set', correction?: number | string) {
    const current = state.value
    if (busy.value || !userId || !current || current.date > today()) return false
    const reps = mode === 'set' ? correction : values.value[kind]
    if (typeof reps !== 'number' || !Number.isInteger(reps) || reps < (mode === 'add' ? 1 : 0) || reps > (mode === 'add' ? 20 : 9999)) { error.value = 'Проверьте число повторов.'; return false }
    const row = current.rows.find(row => row.kind === kind)
    if (!row) return false
    const old = row.reps, next = mode === 'add' ? old + reps : reps, delta = next - old
    if (next > 9999) { error.value = 'За день можно записать до 9999 повторов.'; return false }
    busy.value = true; error.value = ''; generation++
    function apply(change: number) {
      row!.reps += change
      if (current!.weeks[kind] != null) current!.weeks[kind] += change
      if (current!.months[kind] != null) current!.months[kind] += change
      persist(current!)
    }
    apply(delta)
    try {
      const result = await writeService.submit({id:crypto.randomUUID(),userId,module:'gym-bodyweight',date:current.date,kind:mode,body:{exercise:kind,reps},eventAt:new Date().toISOString()})
      if (!disposed && state.value === current) pending.value = result.pending
      if (mode === 'add') store().save(`gym-bodyweight:last:${kind}`, reps)
      return true
    } catch {
      apply(-delta)
      if (!disposed && state.value === current) error.value = 'Не удалось записать. Проверьте число повторов.'
      return false
    } finally {
      cooldown = globalThis.setTimeout(() => { busy.value = false; if (refreshRequested) { refreshRequested = false; void load() } }, 400)
    }
  }
  async function online() {
    if (busy.value) { refreshRequested = true; return }
    await load()
  }
  globalThis.addEventListener('online', online)
  watch(requestedDate, load, {immediate:true})
  onBeforeUnmount(() => { disposed = true; generation++; globalThis.clearTimeout(cooldown); globalThis.removeEventListener('online', online) })
  return { state, rows: computed(() => state.value?.rows ?? []), values, busy, pending, error, save }
}
