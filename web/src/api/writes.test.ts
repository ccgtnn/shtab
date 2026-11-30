import { beforeEach, expect, it, vi } from 'vitest'
import { writeQueue } from '@/shared'
import { writeService } from './writes'
import { BackendPendingError, ConnectionError, todayRepository } from './today'
import type { WriteOperation } from './today.models'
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
  vi.clearAllMocks()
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
    .mockRejectedValueOnce(new Error('Проверьте значения'))
    .mockResolvedValue(null)
  await expect(writeService.submit(op())).rejects.toThrow('Проверьте')
  await expect(writeService.submit(op())).resolves.toEqual({ pending: false })
  expect(await writeQueue.list('fictional-a')).toEqual([])
})
