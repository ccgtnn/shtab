export type Kopecks = string
export type MoneyAccountKind = 'card' | 'cash' | 'savings' | 'investment'
export type MoneyDirection = 'expense' | 'income'
export type MoneyTransactionKind = MoneyDirection | 'transfer' | 'debt_payment' | 'adjustment'
export interface MoneyAccount {
  id: string; name: string; kind: MoneyAccountKind; sort_order: number; archived_at: string | null
  opening_balance: Kopecks; balance: Kopecks; ledger_balance: Kopecks; valuation_date: string | null
}
export interface MoneyCategory { id: string; name: string; direction: MoneyDirection; sort_order: number; archived_at: string | null }
export interface MoneyTransaction {
  id: string; date: string; kind: MoneyTransactionKind; amount: Kopecks; account_id: string
  to_account_id: string | null; category_id: string | null; debt_id: string | null
  direction: 'in' | 'out' | null; note: string | null
}
export interface MoneyDebt {
  id: string; name: string; initial_amount: Kopecks; paid: Kopecks; remaining: Kopecks
  closed_at: string | null; payments: MoneyTransaction[]
}
export interface MoneySnapshot {
  today: string; month: string; currency: 'RUB'; accounts: MoneyAccount[]; categories: MoneyCategory[]
  total_balance: Kopecks; expense_total: Kopecks; income_total: Kopecks; debt_remaining: Kopecks
  expenses_by_category: { category_id: string; name: string; amount: Kopecks }[]
  debts: MoneyDebt[]; transactions: MoneyTransaction[]; recent_expense_categories: string[]
}
