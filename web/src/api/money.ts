import { z } from 'zod'
import { getClient } from './client'
import { BackendPendingError, ConnectionError, PermanentWriteError, writeAuthorization } from './today'
import type { WriteOperation } from './today.models'
import type { MoneySnapshot } from './money.models'

const cents = z.string().regex(/^-?\d+$/)
const positive = z.string().regex(/^\d+$/)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const direction = z.enum(['expense', 'income'])
const account = z.object({
  id: z.string(), name: z.string(), kind: z.enum(['card', 'cash', 'savings', 'investment']),
  sort_order: z.number().int(), archived_at: z.string().nullable(),
  opening_balance: cents, balance: cents, ledger_balance: cents, valuation_date: date.nullable(),
})
const category = z.object({ id: z.string(), name: z.string(), direction, sort_order: z.number().int(), archived_at: z.string().nullable() })
const transaction = z.object({
  id: z.string(), date, kind: z.enum(['expense', 'income', 'transfer', 'debt_payment', 'adjustment']),
  amount: positive, account_id: z.string(), to_account_id: z.string().nullable(), category_id: z.string().nullable(),
  debt_id: z.string().nullable(), direction: z.enum(['in', 'out']).nullable(), note: z.string().nullable(),
})
const debt = z.object({
  id: z.string(), name: z.string(), initial_amount: positive, paid: positive, remaining: positive,
  closed_at: z.string().nullable(), payments: z.array(transaction),
})
const snapshot = z.object({
  today: date, month: date, currency: z.literal('RUB'), accounts: z.array(account), categories: z.array(category),
  total_balance: cents, expense_total: positive, income_total: positive, debt_remaining: positive,
  expenses_by_category: z.array(z.object({ category_id: z.string(), name: z.string(), amount: positive })),
  debts: z.array(debt), transactions: z.array(transaction), recent_expense_categories: z.array(z.string()),
})
function check(error: { code?: string; message?: string } | null) {
  if (!error) return
  if (error.code === 'PGRST202' || error.code === '42883') throw new BackendPendingError()
  if (/^(22|23)[0-9A-Z]{3}$/.test(error.code ?? '')) throw new PermanentWriteError('Проверьте значения, уникальность названия и доступность счёта.')
  if (!error.code || /network|fetch|connection/i.test(error.message ?? '')) throw new ConnectionError()
  throw new Error('Деньги временно недоступны. Попробуйте ещё раз.')
}
export const moneyRepository = {
  async load(month?: string): Promise<MoneySnapshot> {
    const { data, error } = await getClient().rpc('money_snapshot', month ? { p_month: month } : {})
    check(error)
    return snapshot.parse(data)
  },
  async execute(op: WriteOperation): Promise<MoneySnapshot> {
    const authorization = await writeAuthorization(op.userId)
    const { data, error } = await getClient().rpc('money_write', {
      p_date: op.date, p_kind: op.kind, p_payload: op.body, p_idempotency_key: op.id, p_event_at: op.eventAt,
    }).setHeader('Authorization', authorization)
    check(error)
    return snapshot.parse(data)
  },
}
