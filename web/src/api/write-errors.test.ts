import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { writeService } from './writes'
import { PermanentWriteError } from './today'
import { writeQueue } from '@/shared'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(async () => { vi.resetAllMocks(); await writeQueue.clearUser('fictional-errors') })
const operation = (): WriteOperation => ({ id: crypto.randomUUID(), userId: 'fictional-errors', date: '2025-01-08', kind: 'task_done', body: { id: 'fictional-task', done: true }, eventAt: '2025-01-08T12:00:00Z', module: 'today-v1a' })
it.each(['22023', '22P02', '23502', '23503', '23514'])('removes invalid data on SQLSTATE %s', async (code) => {
  vi.mocked(getClient).mockReturnValue({ rpc: async () => ({ error: { code } }) } as unknown as ReturnType<typeof getClient>)
  await expect(writeService.submit(operation())).rejects.toBeInstanceOf(PermanentWriteError)
  expect(await writeQueue.list('fictional-errors')).toEqual([])
})
it.each(['PGRST301', 'PGRST302', '42501', '57014', '53300', 'PGRST000', '500', '503', undefined])('keeps queued data on recoverable/unknown error %s and reports it', async (code) => {
  vi.mocked(getClient).mockReturnValue({ rpc: async () => ({ error: { code } }) } as unknown as ReturnType<typeof getClient>)
  const op = operation()
  await expect(writeService.submit(op)).resolves.toEqual({ pending: true })
  const result = await writeService.flush(op.userId)
  expect(result.pending).toBe(true)
  expect(result.errors.get(op.id)).toBeInstanceOf(Error)
  expect(await writeQueue.list(op.userId)).toHaveLength(1)
})
it('retains writes when the transport rejects with a timeout', async () => {
  vi.mocked(getClient).mockReturnValue({ rpc: async () => { throw new Error('timeout') } } as unknown as ReturnType<typeof getClient>)
  await expect(writeService.submit(operation())).resolves.toEqual({ pending: true })
  expect(await writeQueue.list('fictional-errors')).toHaveLength(1)
})
