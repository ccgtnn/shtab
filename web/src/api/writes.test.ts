import { beforeEach, expect, it, vi } from 'vitest'
import { draftsFor, writeQueue } from '@/shared'
import { writeService } from './writes'
import { BackendPendingError, ConnectionError, PermanentWriteError, todayRepository } from './today'
import type { WriteOperation } from './today.models'
import { gymRepository, GymConflictError } from './gym'
vi.mock('./gym', async (original) => {
  const actual = await original<typeof import('./gym')>()
  return { ...actual, gymRepository: { ...actual.gymRepository, execute: vi.fn() } }
})
vi.mock('./today', async (original) => {
  const actual = await original<typeof import('./today')>()
  return { ...actual, todayRepository: { execute: vi.fn() } }
})
const op = (userId = 'fictional-a'): WriteOperation => ({
  id: crypto.randomUUID(),
  userId,
  date: '2025-01-08',
  kind: 'task_done',
  body: { id: 'fictional-task', done: true },
  eventAt: '2025-01-08T12:00:00Z',
  module: 'today-v1a',
})
beforeEach(async () => {
  vi.resetAllMocks()
  draftsFor('fictional-a').clear()
  await writeQueue.clearUser('fictional-a')
  await writeQueue.clearUser('fictional-b')
})
it('persists before sending and removes only acknowledged operations', async () => {
  const operation = op()
  vi.mocked(todayRepository.execute).mockImplementation(async () => {
    expect((await writeQueue.list(operation.userId))[0]?.idempotency_key).toBe(operation.id)
    return null
  })
  await expect(writeService.submit(operation)).resolves.toEqual({ pending: false })
  expect(await writeQueue.list(operation.userId)).toEqual([])
})
it('keeps the same idempotency key when a connection recovers', async () => {
  const operation = op()
  vi.mocked(todayRepository.execute)
    .mockRejectedValueOnce(new ConnectionError())
    .mockResolvedValueOnce(null)
  expect(await writeService.submit(operation)).toEqual({ pending: true })
  await writeService.flush(operation.userId)
  expect(vi.mocked(todayRepository.execute).mock.calls.map((c) => c[0].id)).toEqual([
    operation.id,
    operation.id,
  ])
  expect(await writeQueue.list(operation.userId)).toEqual([])
})
it('retains operations while SQL is pending review', async () => {
  const operation = op()
  vi.mocked(todayRepository.execute).mockRejectedValue(new BackendPendingError())
  expect(await writeService.submit(operation)).toEqual({ pending: true })
  expect(await writeQueue.list(operation.userId)).toHaveLength(1)
})
it('does not replay another user queue', async () => {
  const foreign = op('fictional-b')
  await writeQueue.enqueue({
    idempotency_key: foreign.id,
    user_id: foreign.userId,
    module: foreign.module,
    payload: foreign,
    queued_at: foreign.eventAt,
  })
  vi.mocked(todayRepository.execute).mockResolvedValue(null)
  await writeService.flush('fictional-a')
  expect(todayRepository.execute).not.toHaveBeenCalled()
  expect(await writeQueue.list('fictional-b')).toHaveLength(1)
})
it('surfaces validation errors without trapping all later operations', async () => {
  vi.mocked(todayRepository.execute)
    .mockRejectedValueOnce(new PermanentWriteError('Проверьте значения'))
    .mockResolvedValue(null)
  await expect(writeService.submit(op())).rejects.toThrow('Проверьте')
  await expect(writeService.submit(op())).resolves.toEqual({ pending: false })
  expect(await writeQueue.list('fictional-a')).toEqual([])
})

it('shares one flush for repeated requests and drains writes arriving during it', async () => {
  const first = op(), second = op()
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let started!: () => void
  const executing = new Promise<void>(resolve => { started = resolve })
  vi.mocked(todayRepository.execute).mockImplementationOnce(async () => { started(); await gate; return null }).mockResolvedValue(null)
  const initial = writeService.submit(first)
  await executing
  const current = writeService.flush(first.userId)
  const repeated = Array.from({ length: 20 }, () => writeService.flush(first.userId))
  expect(repeated.every(promise => promise === current)).toBe(true)
  const next = writeService.submit(second)
  // Wait until the second operation is durable while the first RPC is held.
  await vi.waitFor(async () => expect(await writeQueue.list(first.userId)).toHaveLength(2))
  release()
  await expect(initial).resolves.toEqual({ pending: false })
  await expect(next).resolves.toEqual({ pending: false })
  await Promise.all(repeated)
  expect(vi.mocked(todayRepository.execute).mock.calls.map(([value]) => value.id)).toEqual([first.id, second.id])
})
it('does not loop network failures when many flush callers share the same run', async () => {
  const operation = op()
  await writeQueue.enqueue({ idempotency_key: operation.id, user_id: operation.userId, module: operation.module, payload: operation, queued_at: operation.eventAt })
  vi.mocked(todayRepository.execute).mockRejectedValue(new ConnectionError())
  const results = await Promise.all(Array.from({ length: 20 }, () => writeService.flush(operation.userId)))
  expect(results.every(result => result.pending)).toBe(true)
  expect(todayRepository.execute).toHaveBeenCalledTimes(1)
  expect(await writeQueue.list(operation.userId)).toHaveLength(1)
})

it('retains rejected offline writes across flushes without blocking later writes', async () => {
  const failed = op(), next = { ...op(), eventAt: '2025-01-08T12:00:01Z' }
  let attempts = 0
  vi.mocked(todayRepository.execute).mockImplementation(async operation => {
    if (operation.id !== failed.id) return null
    if (++attempts === 1) throw new ConnectionError()
    throw new PermanentWriteError('Invalid')
  })
  await expect(writeService.submit(failed)).resolves.toEqual({ pending: true })
  await expect(writeService.submit(next)).resolves.toEqual({ pending: false })
  expect(await writeQueue.list(failed.userId)).toEqual([])
  expect(await writeQueue.failed(failed.userId)).toEqual([expect.objectContaining({ payload: failed, failure: 'Сервер отклонил запись' })])
  await writeService.flush(failed.userId)
  expect(vi.mocked(todayRepository.execute).mock.calls.map(([value]) => value.id)).toEqual([failed.id, failed.id, next.id])
  expect(await writeQueue.failed('fictional-b')).toEqual([])
  await writeQueue.clearUser(failed.userId)
  expect(await writeQueue.failed(failed.userId)).toEqual([])
})

it('dispatches tracker operations to the Today repository', async () => {
  const operation: WriteOperation = { ...op(), module: 'tracker-v1a' }
  vi.mocked(todayRepository.execute).mockResolvedValue(null)
  await expect(writeService.submit(operation)).resolves.toEqual({ pending: false })
  expect(todayRepository.execute).toHaveBeenCalledWith(operation)
  expect(gymRepository.execute).not.toHaveBeenCalled()
})

it('preserves the gym draft and notifies subscribers on version conflict', async () => {
  const operation: WriteOperation = { ...op(), module: 'gym-v1', kind: 'save_workout' }
  const store = draftsFor(operation.userId), key = `gym:${operation.date}`
  store.save(key, { pendingId: operation.id, rows: [] })
  const listener = vi.fn(), unsubscribe = writeService.subscribe(listener)
  try {
    vi.mocked(gymRepository.execute).mockRejectedValue(new GymConflictError())
    await expect(writeService.submit(operation)).rejects.toBeInstanceOf(GymConflictError)
    expect(store.read(key, (v): v is object => !!v && typeof v === 'object')).toEqual({ pendingId: null, rows: [], failure: 'conflict' })
    expect(await writeQueue.failed(operation.userId)).toHaveLength(1)
    expect(listener).toHaveBeenCalledWith(operation)
    expect(todayRepository.execute).not.toHaveBeenCalled()
  } finally { unsubscribe() }
})

it('quarantines a queued operation with mismatched module or identity', async () => {
  const operation = op()
  await writeQueue.enqueue({ idempotency_key: operation.id, user_id: operation.userId, module: 'gym-v1', payload: operation, queued_at: operation.eventAt })
  const result = await writeService.flush(operation.userId)
  expect(result.errors.has(operation.id)).toBe(true)
  expect(result.pending).toBe(false)
  expect(await writeQueue.failed(operation.userId)).toHaveLength(1)
  expect(todayRepository.execute).not.toHaveBeenCalled()
  expect(gymRepository.execute).not.toHaveBeenCalled()
})
