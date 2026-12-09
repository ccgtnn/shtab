import { z } from 'zod'
import { getClient } from './client'
import { BackendPendingError, ConnectionError, PermanentWriteError, writeAuthorization } from './today'
import type { Database } from './database.types'
import type { WriteOperation } from './today.models'
const numeric = z.number().finite()
const row = z.object({ exercise_id: z.string(), weight_kg: numeric.nullable(), reps: z.array(numeric) })
const previous = z.object({ date: z.string(), weight_kg: numeric.nullable(), reps: z.array(numeric) })
const exercise = z.object({ id: z.string(), name: z.string(), kind: z.enum(['weighted', 'bodyweight']), sort_order: numeric, archived_at: z.string().nullable(), previous: previous.nullable() })
export const gymSnapshotSchema = z.object({ today: z.string(), date: z.string(), version: numeric, exercises: z.array(row), catalog: z.array(exercise) })
const progress = z.object({ exercise_id: z.string(), unit: z.enum(['kg', 'reps']), from: z.string(), to: z.string(), points: z.array(z.object({ date: z.string(), value: numeric, is_record: z.boolean(), is_personal_best: z.boolean() })), personal_best: z.object({ date: z.string(), value: numeric }).nullable() })
const volume = z.array(z.object({ date: z.string(), exercise_id: z.string(), volume_kg: numeric.nullable(), reps: numeric, sets: numeric }))
const summary = z.object({ from: z.string(), to: z.string(), workouts: numeric, sets: numeric, records: numeric })
export class GymConflictError extends PermanentWriteError {
  constructor() { super('Тренировка изменена на другом устройстве. Сравните записи и начните исправление с актуальной версии.') }
}
function check(error: { code?: string; message?: string; details?: string } | null) {
  if (!error) return
  if (error.code === '23514' && error.details === 'gym_version_conflict') throw new GymConflictError()
  if (/^(22|23)[0-9A-Z]{3}$/.test(error.code ?? '')) throw new PermanentWriteError('Проверьте значения и доступность упражнений. Ввод сохранён в черновике.')
  if (error.code === 'PGRST202' || error.code === '42883') throw new BackendPendingError()
  if (!error.code || /network|fetch|connection/i.test(error.message ?? '')) throw new ConnectionError()
  throw new Error('Тренировки временно недоступны. Попробуйте ещё раз.')
}
export const gymRepository = {
  async days(from: string, to: string) {
    const { data, error } = await getClient().rpc('gym_overview_days', { p_from: from, p_to: to })
    check(error)
    return z.array(z.object({ date: z.string(), exercises: numeric, sets: numeric })).parse(data)
  },
  async load(date?: string) {
    const { data, error } = await getClient().rpc('gym_snapshot', date ? { p_date: date } : {})
    check(error); return gymSnapshotSchema.parse(data)
  },
  async progress(id: string) {
    const { data, error } = await getClient().rpc('gym_progress', { p_exercise_id: id })
    check(error); return progress.parse(data)
  },
  async volume(from: string, to: string) {
    const { data, error } = await getClient().rpc('gym_volume', { p_from: from, p_to: to })
    check(error); return volume.parse(data)
  },
  async summary() {
    const { data, error } = await getClient().rpc('gym_summary', {})
    check(error); return summary.parse(data)
  },
  async execute(op: WriteOperation) {
    const authorization = await writeAuthorization(op.userId)
    type Args = Database['public']['Functions']['gym_write']['Args']
    // Generated PostgreSQL argument types omit SQL NULL; catalog writes require NULL date.
    const args = { p_date: op.date || null, p_kind: op.kind, p_payload: op.body, p_idempotency_key: op.id, p_event_at: op.eventAt }
    const { data, error } = await getClient().rpc('gym_write', args as Args).setHeader('Authorization', authorization)
    check(error); return gymSnapshotSchema.parse(data)
  },
}
