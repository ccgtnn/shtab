import { beforeEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { moneyRepository } from './money'
import { ConnectionError } from './today'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
const rpc = vi.fn(), getSession = vi.fn(), setHeader = vi.fn()
const snapshot = { today: '2026-12-06', month: '2026-12-01', currency: 'RUB', accounts: [], categories: [], total_balance: '9223372036854775807', expense_total: '0', income_total: '0', debt_remaining: '0', expenses_by_category: [], debts: [], transactions: [], recent_expense_categories: [] }
const op: WriteOperation = { id: 'fictional-key', userId: 'fictional-user', date: '2026-12-06', eventAt: '2026-12-06T12:00:00Z', kind: 'account_create', body: { opening_balance: '123450' }, module: 'money-v4a' }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getClient).mockReturnValue({ rpc, auth: { getSession } } as unknown as ReturnType<typeof getClient>)
  getSession.mockResolvedValue({ data: { session: { user: { id: op.userId }, access_token: 'fictional-token' } }, error: null })
  rpc.mockResolvedValue({ data: snapshot, error: null })
  setHeader.mockResolvedValue({ data: snapshot, error: null })
})
it('loads exact integer strings, rejects numeric or fractional responses', async () => {
  expect((await moneyRepository.load('2026-12-01')).total_balance).toBe(snapshot.total_balance)
  expect(rpc).toHaveBeenCalledWith('money_snapshot', { p_month: '2026-12-01' })
  rpc.mockResolvedValueOnce({ data: { ...snapshot, total_balance: 12.5 }, error: null })
  await expect(moneyRepository.load()).rejects.toThrow()
})
it('passes exact operation metadata and verified authorization', async () => {
  rpc.mockReturnValue({ setHeader })
  await moneyRepository.execute(op)
  expect(rpc).toHaveBeenCalledWith('money_write', { p_date: op.date, p_kind: op.kind, p_payload: op.body, p_idempotency_key: op.id, p_event_at: op.eventAt })
  expect(setHeader).toHaveBeenCalledWith('Authorization', 'Bearer fictional-token')
})
it('does not replay under another account', async () => {
  getSession.mockResolvedValue({ data: { session: { user: { id: 'different-user' }, access_token: 'other-token' } }, error: null })
  await expect(moneyRepository.execute(op)).rejects.toBeInstanceOf(ConnectionError)
  expect(rpc).not.toHaveBeenCalled()
})
