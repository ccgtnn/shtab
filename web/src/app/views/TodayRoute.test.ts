import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import { authRepository, todayRepository, writeService, moneyRepository, type MoneySnapshot, type TodaySnapshot } from '@/api'
import TodayRoute from './TodayRoute.vue'
vi.mock('@/api', async original => {
  const actual = await original<typeof import('@/api')>()
  return {
    ...actual,
    authRepository: { session: vi.fn() },
    todayRepository: { load: vi.fn(), compare: vi.fn(), runningTasks: vi.fn() },
    moneyRepository: { load: vi.fn() },
    writeService: { submit: vi.fn(), flush: vi.fn() },
  }
})
const today: TodaySnapshot = {
  date: '2025-01-08', today: '2025-01-08', serverNow: '2025-01-08T12:00:00Z', localTime: '12:00:00',
  ratingsAvailable: false, settings: { timezone: 'UTC', boundary: 4, targetBedtime: '23:00:00' },
  day: null, sleep: null, mainTaskDone:false, rings: { tasks: 0, sleep: 0, pills: 0, trackers: 0 },
  trackers: [], tasks: [], inbox: [], actions: [], actionAxisEnd: 1680,
}
it('opens the shared operation sheet from Today with expense selected', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(todayRepository.load).mockResolvedValue(today)
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  vi.mocked(todayRepository.compare).mockResolvedValue({ mood: null, energy: null, wellbeing: null, efficiency: null, bedtime: null })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  const money: MoneySnapshot = {
    today: '2025-01-08', month: '2025-01-01', currency: 'RUB',
    accounts: [{ id: 'fictional-card', name: 'Пример', kind: 'card', sort_order: 0, archived_at: null, opening_balance: '0', balance: '0', ledger_balance: '0', valuation_date: null }],
    categories: [], total_balance: '0', expense_total: '0', income_total: '0', debt_remaining: '0',
    expenses_by_category: [], debts: [], transactions: [], recent_expense_categories: [],
  }
  vi.mocked(moneyRepository.load).mockResolvedValue(money)
  const w = mount(TodayRoute, { props: { date: today.date }, global: { stubs: {
    RouterLink: { template: '<a><slot /></a>' },
    Sheet: { props: ['open', 'title'], template: '<section v-if="open"><h2>{{ title }}</h2><slot /></section>' },
  } } })
  try {
    await flushPromises()
    expect(todayRepository.load).toHaveBeenCalledWith(today.date)
    expect(moneyRepository.load).not.toHaveBeenCalled()
    await w.findAll('.quick-actions button').find(b => b.text() === '+ трата')!.trigger('click')
    await flushPromises()
    expect(w.get('.money-operation-form [aria-pressed="true"]').text()).toBe('Расход')
    expect((w.get('[data-test="operation-account"]').element as HTMLSelectElement).value).toBe('fictional-card')
  } finally { w.unmount() }
})
