import type { MoneyAccountKind, MoneySnapshot, MoneyTransaction } from '@/api'
import { formatKopecks } from '@/shared'
export const accountKinds: Record<MoneyAccountKind, string> = {
  card: 'Карта', cash: 'Наличные', savings: 'Накопления', investment: 'Инвестиции',
}
const transactionKinds = { expense: 'Расход', income: 'Доход', transfer: 'Перевод', debt_payment: 'Выплата долга', adjustment: 'Корректировка' }
export function shiftMonth(month: string, step: number) {
  const date = new Date(month + 'T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + step)
  return date.toISOString().slice(0, 10)
}
export const monthLabel = (month: string) => new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + 'T00:00:00Z')).replace(/ г\.$/, '')
export const dayLabel = (date: string) => date.split('-').reverse().join('.')
export function transactionLabel(tx: MoneyTransaction, snapshot: MoneySnapshot) {
  return snapshot.categories.find(c => c.id === tx.category_id)?.name ?? transactionKinds[tx.kind]
}
export function transactionAccount(tx: MoneyTransaction, snapshot: MoneySnapshot) {
  const name = (id: string | null) => snapshot.accounts.find(a => a.id === id)?.name ?? 'Счёт'
  return tx.kind === 'transfer' ? name(tx.account_id) + ' → ' + name(tx.to_account_id) : name(tx.account_id)
}
export function transactionAmount(tx: MoneyTransaction) {
  return (tx.kind === 'expense' ? '−' : tx.kind === 'income' ? '+' : '') + formatKopecks(tx.amount)
}
export function shareWidth(amount: string, total: string) {
  const sum = BigInt(total)
  // Display scale only; the numerator and total are calculated by SQL.
  return sum > 0n ? Math.min(100, Number(BigInt(amount) * 10000n / sum) / 100) : 0
}
