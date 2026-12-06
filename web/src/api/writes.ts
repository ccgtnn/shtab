import { draftsFor, writeQueue } from '@/shared'
import type { WriteOperation } from './today.models'
import { PermanentWriteError, todayRepository } from './today'
import { gymRepository, GymConflictError } from './gym'
const listeners = new Set<(op: WriteOperation) => void>()
function settleGym(op: WriteOperation, error?: PermanentWriteError) {
  if (op.module !== 'gym-v1') return
  const store = draftsFor(op.userId), key = `gym:${op.date}`
  const draft = store.read<Record<string, unknown>>(key, (v): v is Record<string, unknown> => !!v && typeof v === 'object')
  if (draft?.pendingId === op.id) {
    if (error) store.save(key, { ...draft, pendingId: null, failure: error instanceof GymConflictError ? 'conflict' : 'invalid' })
    else store.remove(key)
  }
  for (const listener of listeners) listener(op)
}
type FlushResult = { pending: boolean; errors: Map<string, Error> }
type FlushState = { promise: Promise<FlushResult>; requested: boolean }
const running = new Map<string, FlushState>()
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
    (v.module === 'today-v1a' || v.module === 'tracker-v1a' || v.module === 'gym-v1')
  )
}
export const writeService = {
  subscribe(listener: (op: WriteOperation) => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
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
    if (error instanceof PermanentWriteError) throw error
    // A write may have arrived while another flush was ending. Recheck persistence.
    const pending = (await writeQueue.list(op.userId)).some((w) => w.idempotency_key === op.id)
    return { pending }
  },
  flush(userId: string): Promise<{ pending: boolean; errors: Map<string, Error> }> {
    const current = running.get(userId)
    if (current) {
      current.requested = true
      return current.promise
    }
    const state: FlushState = { requested: true, promise: Promise.resolve({ pending: false, errors: new Map() }) }
    // Defer draining until the per-user state is installed, so every caller shares one promise.
    state.promise = Promise.resolve().then(async () => {
      const errors = new Map<string, Error>()
      do {
        state.requested = false
        const records = (await writeQueue.list(userId))
          .filter((w) => w.module === 'today-v1a' || w.module === 'tracker-v1a' || w.module === 'gym-v1')
          .sort((a, b) => a.queued_at.localeCompare(b.queued_at))
        for (const record of records) {
          if (!isOperation(record.payload) || record.payload.userId !== userId) {
            errors.set(record.idempotency_key, new PermanentWriteError('Черновик повреждён.'))
            await writeQueue.reject(userId, record.idempotency_key, 'Повреждённая запись')
            continue
          }
          try {
            if (record.payload.module === 'gym-v1') await gymRepository.execute(record.payload)
            else await todayRepository.execute(record.payload)
            await writeQueue.remove(userId, record.idempotency_key)
            settleGym(record.payload)
          } catch (cause) {
            errors.set(
              record.idempotency_key,
              cause instanceof Error ? cause : new Error('Не удалось сохранить запись.'),
            )
            if (!(cause instanceof PermanentWriteError)) return { pending: true, errors }
            // Gym has its own editable draft; preserve the rejected payload as well.
            await writeQueue.reject(userId, record.idempotency_key, 'Сервер отклонил запись')
            settleGym(record.payload, cause)
          }
        }
      } while (state.requested)
      return { pending: false, errors }
    }).finally(() => running.delete(userId))
    running.set(userId, state)
    return state.promise
  },
}
