import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { writeService } from './writes'
import { PermanentWriteError } from './today'
import { writeQueue } from '@/shared'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(async () => { vi.resetAllMocks(); await writeQueue.clearUser('fictional-errors') })
const operation = (): WriteOperation => ({ id: crypto.randomUUID(), userId: 'fictional-errors', date: '2025-01-08', kind: 'task_done', body: { id: 'fictional-task', done: true }, eventAt: '2025-01-08T12:00:00Z', module: 'today-v1a' })
function mockWrite(setHeader: () => Promise<unknown>) {
  vi.mocked(getClient).mockReturnValue({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'fictional-errors' }, access_token: 'fictional-token' } }, error: null }) },
    rpc: () => ({ setHeader }),
  } as unknown as ReturnType<typeof getClient>)
}
it.each(['22023', '22P02', '23502', '23503', '23514'])('removes invalid data on SQLSTATE %s', async (code) => {
  mockWrite(async () => ({ error: { code } }))
  await expect(writeService.submit(operation())).rejects.toBeInstanceOf(PermanentWriteError)
  expect(await writeQueue.list('fictional-errors')).toEqual([])
})
it.each(['PGRST301', 'PGRST302', '42501', '57014', '53300', 'PGRST000', '500', '503', undefined])('keeps queued data on recoverable/unknown error %s and reports it', async (code) => {
  mockWrite(async () => ({ error: { code } }))
  const op = operation()
  await expect(writeService.submit(op)).resolves.toEqual({ pending: true })
  const result = await writeService.flush(op.userId)
  expect(result.pending).toBe(true)
  expect(result.errors.get(op.id)).toBeInstanceOf(Error)
  expect(await writeQueue.list(op.userId)).toHaveLength(1)
})
it('retains writes when the transport rejects with a timeout', async () => {
  mockWrite(async () => { throw new Error('timeout') })
  await expect(writeService.submit(operation())).resolves.toEqual({ pending: true })
  expect(await writeQueue.list('fictional-errors')).toHaveLength(1)
})

it('retains the old account queue without sending it under the new account', async () => {
  const rpc = vi.fn()
  vi.mocked(getClient).mockReturnValue({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'another-user' }, access_token: 'fictional-other-token' } }, error: null }) },
    rpc,
  } as unknown as ReturnType<typeof getClient>)
  const op = operation()
  await expect(writeService.submit(op)).resolves.toEqual({ pending: true })
  expect(rpc).not.toHaveBeenCalled()
  expect(await writeQueue.list(op.userId)).toEqual([expect.objectContaining({ payload: op })])
  expect(await writeQueue.failed(op.userId)).toEqual([])
})
