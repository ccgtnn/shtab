import { beforeEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { aiAccessRepository } from './ai-access'

vi.mock('./client', () => ({ getClient: vi.fn() }))
const from = vi.fn(), select = vi.fn(), eq = vi.fn(), order = vi.fn(), limit = vi.fn()
const row = { id: 'fictional-log', tool: 'get_day', status: 'ok', duration_ms: 31, created_at: '2025-01-08T12:00:00Z' }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  from.mockReturnValue({ select }); select.mockReturnValue({ eq }); eq.mockReturnValue({ order })
  order.mockReturnValue({ order, limit }); limit.mockResolvedValue({ data: [row], error: null })
})
it('loads only the last 20 metadata rows for this client in deterministic newest-first order', async () => {
  expect(await aiAccessRepository.recentCalls('fictional-client')).toEqual([
    { id: row.id, tool: row.tool, status: 'ok', durationMs: 31, createdAt: row.created_at },
  ])
  expect(from).toHaveBeenCalledExactlyOnceWith('ai_audit')
  expect(select).toHaveBeenCalledExactlyOnceWith('id,tool,status,duration_ms,created_at')
  expect(eq).toHaveBeenCalledExactlyOnceWith('client_id', 'fictional-client')
  expect(order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: false }]])
  expect(limit).toHaveBeenCalledExactlyOnceWith(20)
})
it('handles no audit rows and sanitizes database failures', async () => {
  limit.mockResolvedValueOnce({ data: null, error: null })
  expect(await aiAccessRepository.recentCalls('fictional-client')).toEqual([])
  limit.mockResolvedValueOnce({ data: null, error: { message: 'Fictional sensitive detail' } })
  await expect(aiAccessRepository.recentCalls('fictional-client')).rejects.toThrow('Не удалось загрузить последние вызовы')
})
