import { z } from 'zod'
import { getClient } from './client'
import { ConnectionError, PermanentWriteError, writeAuthorization } from './today'
import type { WriteOperation } from './today.models'
const day = z.array(z.object({ kind: z.enum(['pushups', 'squats']), reps: z.number(), legacy: z.number() }))
const history = z.object({ points: z.array(z.object({ date: z.string(), value: z.number() })), total: z.number(), average: z.number(), best: z.number() })
export type BodyweightDay = z.infer<typeof day>
export type BodyweightHistory = z.infer<typeof history>
function check(error: { code?: string } | null) {
  if (!error) return
  if (/^(22|23|42501)/.test(error.code ?? '')) throw new PermanentWriteError('Проверьте число повторов и дату.')
  throw new ConnectionError()
}
export const bodyweightRepository = {
  async day(date: string) {
    const { data, error } = await getClient().rpc('gym_bodyweight_day', { p_date: date })
    check(error); return day.parse(data)
  },
  async history(kind: string, period: string, from?: string, to?: string) {
    const { data, error } = await getClient().rpc('gym_bodyweight_history', { p_kind: kind, p_period: period, p_from: from, p_to: to })
    check(error); return history.parse(data)
  },
  async execute(op: WriteOperation) {
    const authorization = await writeAuthorization(op.userId)
    const { data, error } = await getClient().rpc('gym_bodyweight_write', { p_date: op.date, p_kind: op.kind, p_payload: op.body, p_idempotency_key: op.id, p_event_at: op.eventAt }).setHeader('Authorization', authorization)
    check(error); return day.parse(data)
  },
}
