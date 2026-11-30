import { writeQueue } from '@/shared'
import type { WriteOperation } from './today.models'
import { BackendPendingError, ConnectionError, todayRepository } from './today'
const running = new Map<string, Promise<{ pending: boolean; errors: Map<string, Error> }>>()
function isOperation(value: unknown): value is WriteOperation {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<WriteOperation>
  return (
    typeof v.id === 'string' &&
    typeof v.userId === 'string' &&
    typeof v.date === 'string' &&
    typeof v.eventAt === 'string' &&
    typeof v.kind === 'string' &&
    !!v.body &&
    (v.module === 'today-v1a' || v.module === 'tracker-v1a')
  )
}
export const writeService = {
  async submit(op: WriteOperation) {
    await writeQueue.enqueue({
      idempotency_key: op.id,
      user_id: op.userId,
      module: op.module,
      payload: op,
      queued_at: op.eventAt,
    })
    const result = await this.flush(op.userId)
    const error = result.errors.get(op.id)
    if (error) throw error
    // A write may have arrived while another flush was ending. Recheck persistence.
    const pending = (await writeQueue.list(op.userId)).some((w) => w.idempotency_key === op.id)
    return { pending }
  },
  flush(userId: string): Promise<{ pending: boolean; errors: Map<string, Error> }> {
    const current = running.get(userId)
    if (current)
      return current.then(async (previous) => {
        const next = await this.flush(userId)
        return { pending: next.pending, errors: new Map([...previous.errors, ...next.errors]) }
      })
    const task = (async () => {
      const errors = new Map<string, Error>()
      const records = (await writeQueue.list(userId))
        .filter((w) => w.module === 'today-v1a' || w.module === 'tracker-v1a')
        .sort((a, b) => a.queued_at.localeCompare(b.queued_at))
      for (const record of records) {
        if (!isOperation(record.payload) || record.payload.userId !== userId) {
          errors.set(record.idempotency_key, new Error('Черновик повреждён.'))
          await writeQueue.remove(userId, record.idempotency_key)
          continue
        }
        try {
          await todayRepository.execute(record.payload)
          await writeQueue.remove(userId, record.idempotency_key)
        } catch (cause) {
          if (cause instanceof ConnectionError || cause instanceof BackendPendingError)
            return { pending: true, errors }
          errors.set(
            record.idempotency_key,
            cause instanceof Error ? cause : new Error('Не удалось сохранить запись.'),
          )
          await writeQueue.remove(userId, record.idempotency_key)
        }
      }
      return { pending: false, errors }
    })().finally(() => running.delete(userId))
    running.set(userId, task)
    return task
  },
}
