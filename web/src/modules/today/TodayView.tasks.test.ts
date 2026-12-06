import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import { authRepository, todayRepository, writeService, moneyRepository, type MoneySnapshot } from '@/api'
import { snapshot } from './testing/fixtures'
import { draftsFor } from '@/shared'
import TodayView from './TodayView.vue'
import { mockToday, controller, viewOptions } from './testing/harness'
vi.mock('@/api', async (original) => {
  const actual = await original<typeof import('@/api')>()
  return {
    ...actual,
    moneyRepository: { load: vi.fn() },
    authRepository: { session: vi.fn() },
    todayRepository: {
      load: vi.fn(),
      compare: vi.fn(),
      runningTasks: vi.fn().mockResolvedValue([]),
    },
    writeService: { submit: vi.fn(), flush: vi.fn() },
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  localStorage.clear()
})
it('renders the wired Today route, blocks future navigation and sends new tasks through SQL', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
  vi.mocked(todayRepository.load).mockImplementation(async (date) => snapshot(date))
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: 3,
    energy: 4,
    wellbeing: 5,
    efficiency: 6,
    bedtime: 1410,
  })
  const w = mount(TodayView, {
    global: {
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
        Sheet: {
          props: ['open', 'title'],
          template: '<section v-if="open" data-test-sheet><h2>{{ title }}</h2><slot /></section>',
        },
      },
    },
  })
  await flushPromises()
  expect(w.findAll('.day-ring')).toHaveLength(4)
  expect(w.text()).not.toContain('+ трата')
  expect(w.get('[aria-label="Следующий день"]').attributes('disabled')).toBeDefined()
  const add = w.findAll('.quick-actions button').find((b) => b.text().includes('дело'))
  draftsFor('fictional-user').save('form:2025-01-08:task:new', {
    id: 'draft-task-a',
    title: 'Черновик А',
    plan: '',
    editing: false,
  })
  await add?.trigger('click')
  await w.get('.task-add-menu button').trigger('click')
  expect((w.get('[data-test-sheet] input').element as HTMLInputElement).value).toBe('Черновик А')
  await w.get('[data-test-sheet] input').setValue('Дело А')
  await w.get('[data-test-sheet] form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_create',
    body: { title: 'Дело А' },
  })
  expect(w.find('[data-test-sheet]').exists()).toBe(false)
  w.unmount()
})

it('shows all daily pills with server availability and unlock captions, and adds inbox tasks from the sole menu', async () => {
  const data = snapshot()
  data.trackers = ['08:00:00', '13:00:00', '21:00:00'].map((time, i) => ({
    id: `pill-${i}`,
    name: `Таблетка ${i}`,
    kind: 'check',
    group: 'pills',
    impact: 1,
    scheduleType: 'daily',
    scheduleDays: [],
    time,
    unlockAt: ['07:00:00', '12:00:00', '20:00:00'][i],
    unit: null,
    startsOn: '2025-01-01',
    marked: false,
    bool: null,
    number: null,
    available: i === 0,
  }))
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  expect(w.findAll('.pill-row')).toHaveLength(3)
  expect(w.findAll('.pill-row.unavailable')).toHaveLength(2)
  expect(w.findAll('.pill-lock').map((caption) => caption.text())).toEqual(
    expect.arrayContaining([expect.stringContaining('12:00'), expect.stringContaining('20:00')]),
  )
  expect(
    w.findAll('.pill-switch input').filter((input) => input.attributes('disabled') !== undefined),
  ).toHaveLength(2)
  expect(w.get('.tasks-panel').text()).toBe('Дела на сегодняПока дел нет')
  expect(w.find('.inbox-link').exists()).toBe(false)
  expect(w.findAll('.quick-actions button').map(button => button.text())).toEqual(['+ действие', '+ дело', '+ трата'])
  await w.findAll('.quick-actions button')[1]?.trigger('click')
  expect(w.findAll('.task-add-menu button').map((b) => b.text())).toEqual([
    'Новое дело на сегодня',
    'Новое дело в кучу',
  ])
  await w.findAll('.task-add-menu button')[1]?.trigger('click')
  await w.get('[data-test-sheet] input').setValue('Дело в куче А')
  await w.get('[data-test-sheet] form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_inbox_create',
    body: { title: 'Дело в куче А' },
  })
  w.unmount()
})

it('switches dates from the calendar without saving sleep and offers existing inbox tasks through the bottom menu', async () => {
  const data = snapshot()
  data.inbox = [
    {
      id: 'inbox-a',
      title: 'Дело из кучи А',
      main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: null,
      factMin: null,
    },
  ]
  mockToday(data)
  vi.mocked(todayRepository.load).mockImplementation(async (date) => ({
    ...snapshot(date),
    inbox: data.inbox,
  }))
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('input[aria-label="Лёг"]').setValue('1455')
  await w.get('.date-label').trigger('click')
  await w.findAll('.recent-days button')[0]?.trigger('click')
  await flushPromises()
  expect(todayRepository.load).toHaveBeenLastCalledWith('2025-01-02')
  expect(writeService.submit).not.toHaveBeenCalled()
  await w.get('.return-today').trigger('click')
  await flushPromises()
  expect((w.get('input[aria-label="Лёг"]').element as HTMLInputElement).value).toBe('1455')
  await w.findAll('.quick-actions button')[1]?.trigger('click')
  expect(w.findAll('.task-add-menu button').map((button) => button.text())).toEqual([
    'Новое дело на сегодня',
    'Новое дело в кучу',
    'Из кучи',
  ])
  await w.findAll('.task-add-menu button')[2]?.trigger('click')
  await w.get('[aria-label="На сегодня: Дело из кучи А"]').trigger('click')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_today',
    body: { id: 'inbox-a' },
  })
  w.unmount()
})

it('shows only positive-impact tracker capsules while keeping zero-impact pills in their own block', async () => {
  const data = snapshot()
  data.trackers = [1, 0, -1].map((impact, i) => ({
    id: `tracker-${i}`,
    name: `Привычка ${i}`,
    group: 'habits',
    kind: 'check',
    impact,
    scheduleType: 'daily',
    scheduleDays: [],
    startsOn: '2025-01-01',
    unit: null,
    time: null,
    marked: false,
    bool: null,
    number: null,
    available: true,
  }))
  data.trackers.push({ ...data.trackers[1]!, id: 'pill-a', name: 'Таблетка А', group: 'pills' })
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  expect(w.findAll('.tracker-capsule').map((button) => button.text())).toEqual(['Привычка 0'])
  expect(w.get('.pills-panel').text()).toContain('Таблетка А')
  w.unmount()
})

it.each(['2025-01-08', '2025-01-07'])(
  'opens saved sleep or ratings in view mode and an empty date in edit mode: %s',
  async (date) => {
    for (const kind of ['sleep', 'ratings', 'empty'] as const) {
      const data = snapshot(date)
      if (kind === 'sleep')
        data.sleep = {
          id: 'sleep-a',
          bedMinute: 1380,
          wakeMinute: 1920,
          duration: 540,
          segments: [],
        }
      if (kind === 'ratings')
        data.day = { mood: 7, energy: null, wellbeing: null, efficiency: null, note: '' }
      mockToday(data)
      const { w, vm } = await controller()
      expect(vm.expanded.value).toBe(kind === 'empty')
      expect(writeService.submit).not.toHaveBeenCalled()
      w.unmount()
    }
  },
)

it('shows the inbox count and plan, deletes after four seconds, and moves the remaining item', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const data = snapshot()
  data.inbox = ['a', 'b'].map((id, index) => ({
    id: `inbox-${id}`, title: `Дело ${id}`, main: false, doneAt: null,
    timerStartedAt: null, planMin: index === 0 ? 30 : null, factMin: null,
  }))
  mockToday(data)
  vi.mocked(writeService.submit).mockImplementation(async op => {
    data.inbox = data.inbox.filter(item => item.id !== op.body.id)
    return { pending: false }
  })
  const w = mount(TodayView, viewOptions)
  try {
    await flushPromises()
    expect(w.findAll('.quick-actions button').map(button => button.text())).toEqual(['+ действие', '+ дело', '+ трата'])
    expect(w.get('.tasks-panel .inbox-link').text()).toBe('Куча (2)')
    await w.get('.tasks-panel .inbox-link').trigger('click')
    expect(w.get('[data-test-sheet] h2').text()).toBe('Куча · 2')
    expect(w.findAll('.inbox-choice')[0]?.text()).toContain('30 мин')
    expect(w.findAll('.inbox-choice')[1]?.text()).not.toContain('мин')
    await w.get('[aria-label="Удалить: Дело a"]').trigger('click')
    expect(w.findAll('.inbox-choice')).toHaveLength(1)
    expect(w.get('[data-test-sheet] h2').text()).toBe('Куча · 1')
    expect(w.get('.inbox-undo').text()).toContain('Удалено ·Отменить')
    await vi.advanceTimersByTimeAsync(3999)
    expect(writeService.submit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1); await flushPromises()
    expect(writeService.submit).toHaveBeenNthCalledWith(1, expect.objectContaining({
      module: 'today-v1a', date: data.date, kind: 'task_delete', body: { id: 'inbox-a' },
    }))
    expect(w.get('.tasks-panel .inbox-link').text()).toBe('Куча (1)')
    expect(w.findAll('.inbox-choice')).toHaveLength(1)
    expect(w.find('.inbox-undo').exists()).toBe(false)
    await w.get('[aria-label="На сегодня: Дело b"]').trigger('click')
    await flushPromises()
    expect(writeService.submit).toHaveBeenNthCalledWith(2, expect.objectContaining({
      module: 'today-v1a', date: data.date, kind: 'task_today', body: { id: 'inbox-b' },
    }))
    expect(w.findAll('.quick-actions button').map(button => button.text())).toEqual(['+ действие', '+ дело', '+ трата'])
    expect(w.find('.tasks-panel .inbox-link').exists()).toBe(false)
    expect(w.find('[data-test-sheet]').exists()).toBe(false)
  } finally { w.unmount() }
})

it('undoes removal without queuing task_delete', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const data = snapshot()
  data.inbox = [{ id: 'inbox-a', title: 'Дело А', main: false, doneAt: null, timerStartedAt: null, planMin: 50, factMin: null }]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  try {
    await flushPromises()
    await w.get('.inbox-link').trigger('click')
    await w.get('[aria-label="Удалить: Дело А"]').trigger('click')
    expect(w.findAll('.inbox-choice')).toHaveLength(0)
    expect(w.get('[data-test-sheet] h2').text()).toBe('Куча · 0')
    await vi.advanceTimersByTimeAsync(2000)
    await w.get('[aria-label="Отменить удаление: Дело А"]').trigger('click')
    expect(w.findAll('.inbox-choice')).toHaveLength(1)
    expect(w.get('[data-test-sheet] h2').text()).toBe('Куча · 1')
    await vi.advanceTimersByTimeAsync(4000)
    expect(writeService.submit).not.toHaveBeenCalled()
  } finally { w.unmount() }
})

it('opens the shared operation sheet from Today with expense selected', async () => {
  mockToday(snapshot())
  const money: MoneySnapshot = {
    today: '2025-01-08', month: '2025-01-01', currency: 'RUB',
    accounts: [{ id: 'fictional-card', name: 'Пример', kind: 'card', sort_order: 0, archived_at: null, opening_balance: '0', balance: '0', ledger_balance: '0', valuation_date: null }],
    categories: [], total_balance: '0', expense_total: '0', income_total: '0', debt_remaining: '0',
    expenses_by_category: [], debts: [], transactions: [], recent_expense_categories: [],
  }
  vi.mocked(moneyRepository.load).mockResolvedValue(money)
  const w = mount(TodayView, viewOptions)
  try {
    await flushPromises()
    expect(moneyRepository.load).not.toHaveBeenCalled()
    await w.findAll('.quick-actions button').find(b => b.text() === '+ трата')!.trigger('click')
    await flushPromises()
    expect(w.get('.money-operation-form [aria-pressed="true"]').text()).toBe('Расход')
    expect((w.get('[data-test="operation-account"]').element as HTMLSelectElement).value).toBe('fictional-card')
  } finally { w.unmount() }
})
