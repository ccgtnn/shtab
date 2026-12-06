import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { authRepository, moneyRepository, writeService, type MoneySnapshot } from '@/api'
import MoneyView from './MoneyView.vue'
vi.mock('@/api', async original => {
  const actual = await original<typeof import('@/api')>()
  return { ...actual, authRepository: { session: vi.fn() }, moneyRepository: { load: vi.fn() }, writeService: { submit: vi.fn(), flush: vi.fn() } }
})
const empty = (): MoneySnapshot => ({
  today: '2026-12-06', month: '2026-12-01', currency: 'RUB', accounts: [], categories: [],
  total_balance: '0', expense_total: '0', income_total: '0', debt_remaining: '0',
  expenses_by_category: [], debts: [], transactions: [], recent_expense_categories: [],
})
const account = { id: 'fictional-a', name: 'Пример', kind: 'investment' as const, sort_order: 0, archived_at: null, opening_balance: '100000', balance: '1234567', ledger_balance: '100000', valuation_date: '2026-12-05' }
const options = { global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, Sheet: { props: ['open', 'title'], template: '<section v-if="open"><h2>{{ title }}</h2><slot /></section>' } } } }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
})
it('renders SQL totals, expenses, investment value and debt with payment sheet', async () => {
  vi.mocked(moneyRepository.load).mockResolvedValue({
    ...empty(), accounts: [account], total_balance: '1234567', expense_total: '25000', debt_remaining: '50000',
    expenses_by_category: [{ category_id: 'cat', name: 'Пример категории', amount: '25000' }],
    debts: [{ id: 'debt', name: 'Пример долга', initial_amount: '80000', paid: '30000', remaining: '50000', closed_at: null, payments: [] }],
  })
  const w = mount(MoneyView, options); await flushPromises()
  expect(w.get('[data-test="total"]').text()).toContain('12 345,67 ₽')
  expect(w.get('[data-test="expense"]').text()).toContain('250,00 ₽')
  expect(w.get('[data-test="debt"]').text()).toContain('500,00 ₽')
  expect(w.text()).toContain('оценка на 05.12.2026')
  expect(w.get('.money-share i').attributes('style')).toContain('100%')
  expect(w.get('[aria-label="Следующий месяц"]').attributes('disabled')).toBeDefined()
  await w.get('.money-debt').trigger('click')
  expect(w.text()).toContain('История выплат')
  w.unmount()
})
it('hides debt total with no debts and loads previous month', async () => {
  vi.mocked(moneyRepository.load).mockResolvedValue({ ...empty(), accounts: [account] })
  const w = mount(MoneyView, options); await flushPromises()
  expect(w.find('[data-test="debt"]').exists()).toBe(false)
  await w.get('[aria-label="Предыдущий месяц"]').trigger('click'); await flushPromises()
  expect(moneyRepository.load).toHaveBeenLastCalledWith('2026-11-01')
  w.unmount()
})
it('opens empty setup and creates consecutive accounts through money-v4a queue', async () => {
  vi.mocked(moneyRepository.load).mockResolvedValueOnce(empty()).mockResolvedValue({ ...empty(), accounts: [account] })
  const w = mount(MoneyView, options); await flushPromises()
  expect(w.text()).toContain('Добавьте счета')
  expect(w.find('[data-test="total"]').exists()).toBe(false)
  const inputs = w.findAll('.money-account-form input')
  await inputs[0]!.setValue('Пример счёта')
  await inputs[1]!.setValue('1234,5')
  await w.get('.money-account-form').trigger('submit'); await flushPromises()
  expect(writeService.submit).toHaveBeenCalledWith(expect.objectContaining({
    module: 'money-v4a', userId: 'fictional-user', date: '2026-12-06', kind: 'account_create',
    body: expect.objectContaining({ name: 'Пример счёта', kind: 'card', opening_balance: '123450' }),
  }))
  expect(w.find('.money-account-form').exists()).toBe(true)
  expect((w.findAll('.money-account-form input')[0]!.element as HTMLInputElement).value).toBe('')
  w.unmount()
})
