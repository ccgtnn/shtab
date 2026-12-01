import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { authRepository, todayRepository, writeService, BackendPendingError } from '@/api'
import { useToday } from './useToday'
import { snapshot } from './testing/fixtures'
import HealthPanel from './components/HealthPanel.vue'
import TaskList from './components/TaskList.vue'
import DayRings from './components/DayRings.vue'
import ActiveTimer from './components/ActiveTimer.vue'
import DateSelector from './components/DateSelector.vue'
import { draftsFor } from '@/shared'
import TodayView from './TodayView.vue'
import { taskForm, trackerForm } from './forms'
vi.mock('@/api', async (original) => {
  const actual = await original<typeof import('@/api')>()
  return {
    ...actual,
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
const health = {
  bedMinute: 1380,
  wakeMinute: 1920,
  mood: 5,
  energy: 5,
  wellbeing: 5,
  efficiency: 5,
  note: '',
}
describe('Today UI contracts', () => {
  it('uses server ring fractions and exposes four labels', () => {
    const w = mount(DayRings, { props: { values: snapshot().rings } })
    expect(w.findAll('svg')).toHaveLength(4)
    const ring = w.findAll('.ring-fill')[0]!
    const circumference = Number(ring.attributes('stroke-dasharray')?.split(' ')[0])
    expect(Number(ring.attributes('stroke-dashoffset')) / circumference).toBeCloseTo(0.25)
    expect(w.findAll('svg')[0]?.attributes('aria-label')).toBe('дела: 75%')
    expect(w.text()).not.toContain('74')
  })
  it('locks only ratings before server says 19:00, keeping sleep editable', () => {
    const w = mount(HealthPanel, {
      props: { snapshot: snapshot(), comparison: null, period: 'week', expanded: true, health },
    })
    expect(w.findAll('input[type=range]')).toHaveLength(2)
    expect(w.text()).toContain('19:00')
  })
  it('opens historical ratings and clamps slider presentation without changing source values', () => {
    const w = mount(HealthPanel, {
      props: {
        snapshot: snapshot('2025-01-07'),
        comparison: null,
        period: 'week',
        expanded: true,
        health: { ...health, bedMinute: 900, wakeMinute: 2400 },
      },
    })
    expect(w.findAll('input[type=range]')).toHaveLength(6)
    expect((w.findAll('input')[0]?.element as HTMLInputElement).value).toBe('1260')
    expect(w.emitted('health')).toBeUndefined()
  })
  it('allows dragging only on handles and offers keyboard reorder', async () => {
    const tasks = ['a', 'b'].map((id) => ({
      id,
      title: `Дело ${id}`,
      main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: null,
      factMin: null,
    }))
    const w = mount(TaskList, { props: { tasks } })
    await w.get('.task-row').trigger('pointerdown', { button: 0 })
    expect(w.emitted('reorder')).toBeUndefined()
    await w.findAll('.drag-handle')[0]?.trigger('keydown.down')
    expect(w.emitted('reorder')?.[0]).toEqual([['b', 'a']])
  })
  it('keeps main task actionable and exposes soft-delete command', async () => {
    const w = mount(TaskList, {
      props: {
        tasks: [
          {
            id: 'a',
            title: 'Дело А',
            main: true,
            doneAt: null,
            timerStartedAt: null,
            planMin: null,
            factMin: null,
          },
        ],
      },
    })
    expect(w.find('.drag-handle').exists()).toBe(false)
    await w.get('.menu-button').trigger('click')
    await w.get('.task-popover .error').trigger('click')
    expect(w.emitted('change')?.[0]).toEqual(['a', 'task_delete'])
  })
  it('validates form-only constraints', () => {
    expect(taskForm.safeParse({ title: ' ', plan: 0 }).success).toBe(false)
    expect(
      trackerForm.safeParse({
        name: 'Привычка Б',
        kind: 'check',
        group: 'habits',
        impact: 1,
        scheduleType: 'weekly',
        scheduleDays: [],
        time: '',
        unit: '',
        startsOn: '2025-01-01',
      }).success,
    ).toBe(false)
  })
})
it('persists rating drafts without submitting until Save and refuses a future date', async () => {
  vi.useFakeTimers()
  const data = snapshot('2025-01-07')
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(todayRepository.load).mockResolvedValue(data)
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  for (let i = 0; i < 12; i++) await Promise.resolve()
  vm.health.mood = 7
  vm.rememberHealth('day')
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:day')).toContain('7')
  await vi.advanceTimersByTimeAsync(999)
  expect(writeService.submit).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10000)
  expect(writeService.submit).not.toHaveBeenCalled()
  await vm.saveHealth()
  expect(writeService.submit).toHaveBeenCalledTimes(1)
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0].body.mood).toBe(7)
  const calls = vi.mocked(todayRepository.load).mock.calls.length
  await vm.navigate(2)
  expect(todayRepository.load).toHaveBeenCalledTimes(calls)
  w.unmount()
})
it('reports unavailable RPCs without inventing computed scores', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(todayRepository.load).mockRejectedValue(new BackendPendingError())
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  for (let i = 0; i < 12; i++) await Promise.resolve()
  expect(vm.backendPending.value).toBe(true)
  expect(vm.snapshot.value).toBeNull()
  w.unmount()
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

it('keeps replay errors visible after loading the latest server snapshot', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({
    pending: false,
    errors: new Map([['fictional-op', new Error('Invalid')]]),
  })
  vi.mocked(todayRepository.load).mockResolvedValue(snapshot())
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  await flushPromises()
  expect(vm.snapshot.value).not.toBeNull()
  expect(vm.error.value).toContain('Черновики сохранены')
  w.unmount()
})

it('can stop a just-started offline timer without inventing fact minutes', async () => {
  const data = snapshot()
  data.tasks = [
    {
      id: 'fictional-task',
      title: 'Дело А',
      main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: null,
      factMin: 2,
    },
  ]
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(todayRepository.load).mockResolvedValue(data)
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: true })
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  await flushPromises()
  await vm.taskCommand('fictional-task', 'task_start')
  expect(vm.displayTasks.value[0]?.timerStartedAt).not.toBeNull()
  await vm.taskCommand('fictional-task', 'task_stop')
  expect(vm.displayTasks.value[0]?.timerStartedAt).toBeNull()
  expect(vm.displayTasks.value[0]?.factMin).toBe(2)
  expect(vi.mocked(writeService.submit).mock.calls.map((c) => c[0].kind)).toEqual([
    'task_start',
    'task_stop',
  ])
  w.unmount()
})

function mockToday(data = snapshot()) {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
  vi.mocked(todayRepository.load).mockImplementation(async (date) =>
    date ? { ...data, date } : data,
  )
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
}
it('Cancel discards all unsaved health parts, restores saved values and performs no write', async () => {
  const data = snapshot('2025-01-07')
  data.day = { mood: 4, energy: 5, wellbeing: 6, efficiency: 7, note: 'Комментарий А' }
  data.sleep = { id: 'sleep-a', bedMinute: 1380, wakeMinute: 1920, duration: 540, segments: [] }
  data.trackers = [{ id: 'symptom-a', name: 'Симптом А', group: 'symptoms', kind: 'check', impact: -1, scheduleType: 'daily', scheduleDays: [], time: null, unit: null, startsOn: '2025-01-01', bool: false, number: null, marked: false, available: true }]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('.health-footer button').trigger('click')
  await w.get('input[aria-label="Лёг"]').setValue('1455')
  const rating = w.findAll('.rating-input input[type="range"]')[0]!
  await rating.setValue('9')
  expect(w.get('.save-indicator').text()).toBe('черновик')
  const cancel = w.findAll('.health-save button').find(button => button.text() === 'Отмена')!
  await cancel.trigger('click')
  expect(writeService.submit).not.toHaveBeenCalled()
  expect(w.find('.health-form').exists()).toBe(false)
  expect(w.get('.save-indicator').text()).toBe('сохранено')
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:sleep')).toBeNull()
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:day')).toBeNull()
  await w.get('.health-footer button').trigger('click')
  expect(w.get('input[aria-label="Лёг"]').element).toHaveProperty('value', '1380')
  expect(w.findAll('.rating-input input[type="range"]')[0]!.element).toHaveProperty('value', '4')
  w.unmount()
})

it('Cancel clears an empty date back to form defaults and does not persist the draft on remount', async () => {
  const data = snapshot('2025-01-07')
  data.trackers = [{ id: 'symptom-a', name: 'Симптом А', group: 'symptoms', kind: 'check', impact: -1, scheduleType: 'daily', scheduleDays: [], time: null, unit: null, startsOn: '2025-01-01', bool: false, number: null, marked: false, available: true }]
  mockToday(data)
  const first = await controller()
  first.vm.health.bedMinute = 1455; first.vm.rememberHealth('sleep')
  first.vm.health.note = 'Комментарий Б'; first.vm.rememberHealth('day', 'wellbeing_note')
  first.vm.rememberSymptom('symptom-a', true)
  first.vm.cancelHealth()
  expect(first.vm.expanded.value).toBe(true)
  expect(first.vm.health.note).toBe('')
  expect(first.vm.health.bedMinute).toBe(1380)
  expect(first.vm.healthDirty.value).toBe(false)
  expect(first.vm.symptomDraft.value).toEqual({})
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:symptoms')).toBeNull()
  expect(writeService.submit).not.toHaveBeenCalled()
  first.w.unmount()
  const second = await controller()
  expect(second.vm.healthDirty.value).toBe(false)
  expect(second.vm.health.note).toBe('')
  second.w.unmount()
})

it('opens the requested Today date from the Overview link without writing', async () => {
  mockToday(snapshot())
  const w = mount(TodayView, { ...viewOptions, props: { date: '2025-01-07' } })
  await flushPromises()
  expect(todayRepository.load).toHaveBeenCalledWith('2025-01-07')
  expect(w.get('.today-heading').text()).toContain('7 января')
  expect(writeService.submit).not.toHaveBeenCalled()
  w.unmount()
})
async function controller() {
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  for (let i = 0; i < 20; i++) await Promise.resolve()
  return { w, vm }
}
const viewOptions = {
  global: {
    stubs: {
      RouterLink: { template: '<a><slot /></a>' },
      Sheet: {
        props: ['open', 'title'],
        template: '<section v-if="open" data-test-sheet><h2>{{ title }}</h2><slot /></section>',
      },
    },
  },
}

it('keeps sleep, ratings and comment as drafts through refresh and remount until explicit Save', async () => {
  mockToday(snapshot('2025-01-07'))
  vi.useFakeTimers()
  const first = await controller()
  first.vm.health.bedMinute = 1455
  first.vm.rememberHealth('sleep')
  await vi.advanceTimersByTimeAsync(1500)
  expect(writeService.submit).not.toHaveBeenCalled()
  first.vm.health.energy = 7
  first.vm.health.note = 'Комментарий А'
  first.vm.rememberHealth('day')
  await vi.advanceTimersByTimeAsync(65000)
  expect(writeService.submit).not.toHaveBeenCalled()
  expect(first.vm.health.bedMinute).toBe(1455)
  first.w.unmount()
  const second = await controller()
  expect(second.vm.health.bedMinute).toBe(1455)
  expect(second.vm.health.energy).toBe(7)
  expect(second.vm.health.note).toBe('Комментарий А')
  expect(second.vm.status.value).toBe('draft')
  await vi.advanceTimersByTimeAsync(1500)
  expect(vi.mocked(writeService.submit).mock.calls.map(([op]) => op.kind)).not.toContain('sleep')
  await second.vm.saveHealth()
  expect(
    vi.mocked(writeService.submit).mock.calls.find(([op]) => op.kind === 'sleep')?.[0].body
      .bed_minute,
  ).toBe(1455)
  second.w.unmount()
})

it('clears an explicitly queued sleep draft after reconnect confirms the same values', async () => {
  const data = snapshot()
  mockToday(data)
  vi.mocked(writeService.submit).mockResolvedValue({ pending: true })
  const { w, vm } = await controller()
  vm.health.bedMinute = 1440
  vm.rememberHealth('sleep')
  await vm.saveHealth()
  expect(vm.status.value).toBe('draft')
  data.sleep = { id: 'sleep-a', bedMinute: 1440, wakeMinute: 1920, duration: 480, segments: [] }
  await vm.reconnect()
  expect(
    draftsFor('fictional-user').read('today:2025-01-08:sleep', (v): v is object => !!v),
  ).toBeNull()
  expect(vm.status.value).toBe('saved')
  w.unmount()
})

it('hides empty rating bars before 19:00 but displays already saved ratings in view mode', async () => {
  const data = snapshot()
  const w = mount(HealthPanel, {
    props: { snapshot: data, comparison: null, period: 'week', expanded: false, health },
  })
  expect(w.findAll('.rating-row')).toHaveLength(0)
  expect(w.text().match(/Оценки откроются в 19:00/g)).toHaveLength(1)
  await w.setProps({
    snapshot: { ...data, day: { mood: 6, energy: 5, wellbeing: 7, efficiency: 8, note: '' } },
  })
  expect(w.findAll('.rating-row')).toHaveLength(4)
  w.unmount()
})

it('offers exactly the last seven logical days and a return-to-today button', async () => {
  const w = mount(DateSelector, {
    props: { date: '2025-01-08', today: '2025-01-08', loading: false },
  })
  await w.get('.date-label').trigger('click')
  const days = w.findAll('.recent-days button')
  expect(days).toHaveLength(7)
  expect(days[0]?.text()).toContain('2')
  expect(days[6]?.text()).toContain('8')
  await days[0]?.trigger('click')
  expect(w.emitted('select')?.[0]).toEqual(['2025-01-02'])
  expect(w.find('.recent-days').exists()).toBe(false)
  await w.setProps({ date: '2025-01-02' })
  await w.get('.return-today').trigger('click')
  expect(w.emitted('select')?.[1]).toEqual(['2025-01-08'])
  w.unmount()
})

it('replaces an unplanned tracker ring with a dash, keeping a scheduled zero as a ring', async () => {
  const w = mount(DayRings, { props: { values: snapshot().rings, hasTrackers: false } })
  expect(w.findAll('svg')).toHaveLength(3)
  expect(w.get('.ring-empty').attributes('aria-label')).toContain('не запланированы')
  await w.setProps({ hasTrackers: true })
  expect(w.findAll('svg')).toHaveLength(4)
  expect(w.find('.ring-empty').exists()).toBe(false)
  w.unmount()
})

it('ticks the pinned timer display, switches to hours and emits Stop without calculating fact_min', async () => {
  vi.useFakeTimers()
  vi.setSystemTime('2025-01-08T12:02:05Z')
  const task = {
    id: 'a',
    title: 'Дело А',
    date: '2025-01-08',
    main: false,
    doneAt: null,
    timerStartedAt: '2025-01-08T12:00:00Z',
    planMin: null,
    factMin: 3,
  }
  const w = mount(ActiveTimer, { props: { task } })
  expect(w.get('output').text()).toBe('02:05')
  await vi.advanceTimersByTimeAsync(2000)
  expect(w.get('output').text()).toBe('02:07')
  await w.setProps({ task: { ...task, timerStartedAt: '2025-01-08T11:00:00Z' } })
  expect(w.get('output').text()).toBe('1:02')
  await w.get('button').trigger('click')
  expect(w.emitted('stop')).toHaveLength(1)
  expect(task.factMin).toBe(3)
  w.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('blocks starts while a task on another date runs, and stops it using its own date', async () => {
  const data = snapshot()
  const task = {
    id: 'current',
    title: 'Дело А',
    main: false,
    doneAt: null,
    timerStartedAt: null,
    planMin: null,
    factMin: null,
  }
  data.tasks = [task]
  mockToday(data)
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([
    {
      ...task,
      id: 'previous',
      title: 'Дело Б',
      date: '2025-01-07',
      timerStartedAt: '2025-01-08T11:00:00Z',
    },
  ])
  const { w, vm } = await controller()
  expect(vm.activeTimer.value?.id).toBe('previous')
  await vm.taskCommand('current', 'task_start')
  expect(writeService.submit).not.toHaveBeenCalled()
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  await vm.taskCommand('previous', 'task_stop', undefined, '2025-01-07')
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    date: '2025-01-07',
    kind: 'task_stop',
    body: { id: 'previous' },
  })
  expect(vm.activeTimer.value).toBeNull()
  w.unmount()
})

it('blocks a second timer immediately while the first start is still in flight', async () => {
  const data = snapshot()
  data.tasks = ['a', 'b'].map((id) => ({
    id,
    title: `Дело ${id}`,
    main: false,
    doneAt: null,
    timerStartedAt: null,
    planMin: null,
    factMin: null,
  }))
  mockToday(data)
  let finish!: (value: { pending: boolean }) => void
  vi.mocked(writeService.submit).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const { w, vm } = await controller()
  const first = vm.taskCommand('a', 'task_start')
  await vm.taskCommand('b', 'task_start')
  expect(writeService.submit).toHaveBeenCalledTimes(1)
  expect(vm.activeTimer.value?.id).toBe('a')
  finish({ pending: true })
  await first
  const list = mount(TaskList, { props: { tasks: vm.displayTasks.value } })
  expect(list.findAll('.timer-button')[0]?.attributes('disabled')).toBeUndefined()
  expect(list.findAll('.timer-button')[1]?.attributes('disabled')).toBeDefined()
  expect(list.find('.panel-links').exists()).toBe(false)
  list.unmount()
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

it('switches dates from the calendar without saving sleep and offers existing inbox tasks only in the bottom menu', async () => {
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
  await w.get('.inbox-choice').trigger('click')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_today',
    body: { id: 'inbox-a' },
  })
  w.unmount()
})

it.each([
  [0, 'без плана', null],
  [30, '30 мин', 30],
  [90, '1 ч 30 мин', 90],
  [240, '4 ч', 240],
] as const)(
  'sets the new-task plan slider to %i minutes and saves the same plan_min',
  async (minutes, label, stored) => {
    mockToday()
    const w = mount(TodayView, viewOptions)
    await flushPromises()
    await w.findAll('.quick-actions button')[1]?.trigger('click')
    await w.get('.task-add-menu button').trigger('click')
    await w.get('input[maxlength="500"]').setValue('Дело А')
    const slider = w.get('input[aria-label="План, минут"]')
    expect(slider.attributes()).toMatchObject({ type: 'range', min: '0', max: '240', step: '5' })
    await slider.setValue(minutes)
    expect(w.get('output[for="task-plan"]').text()).toBe(label)
    await w.get('[data-test-sheet] form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
      kind: 'task_create',
      body: { plan_min: stored },
    })
    w.unmount()
  },
)

it('loads an existing task plan into the same slider and saves editing to plan_min', async () => {
  const data = snapshot()
  data.tasks = [
    {
      id: 'task-a',
      title: 'Дело А',
      main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: 30,
      factMin: null,
    },
  ]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('.menu-button').trigger('click')
  await w.get('.task-popover button').trigger('click')
  expect(w.get('output[for="task-plan"]').text()).toBe('30 мин')
  await w.get('input[aria-label="План, минут"]').setValue(90)
  await w.get('[data-test-sheet] form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'task_update',
    body: { id: 'task-a', plan_min: 90 },
  })
  w.unmount()
})

it('keeps oversized legacy plans unchanged until explicitly saving the bounded form', async () => {
  const data = snapshot()
  data.tasks = [
    {
      id: 'task-a',
      title: 'Дело А',
      main: false,
      doneAt: null,
      timerStartedAt: null,
      planMin: 300,
      factMin: null,
    },
  ]
  mockToday(data)
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  await w.get('.menu-button').trigger('click')
  await w.get('.task-popover button').trigger('click')
  expect((w.get('input[aria-label="План, минут"]').element as HTMLInputElement).value).toBe('240')
  expect(data.tasks[0]?.planMin).toBe(300)
  expect(writeService.submit).not.toHaveBeenCalled()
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

it('restores a rating/comment draft without auto-opening edit mode over saved data', async () => {
  const data = snapshot('2025-01-07')
  data.day = { mood: 5, energy: null, wellbeing: null, efficiency: null, note: 'Комментарий А' }
  draftsFor('fictional-user').save('today:2025-01-07:day', {
    mood: 8,
    energy: null,
    wellbeing: null,
    efficiency: null,
    wellbeing_note: 'Комментарий Б',
  })
  mockToday(data)
  const { w, vm } = await controller()
  expect(vm.expanded.value).toBe(false)
  expect(vm.health.mood).toBe(8)
  expect(vm.health.note).toBe('Комментарий Б')
  expect(vm.status.value).toBe('draft')
  expect(writeService.submit).not.toHaveBeenCalled()
  w.unmount()
})

it('keeps ratings, comment and symptoms local until the single block Save button is clicked', async () => {
  const data = snapshot('2025-01-07')
  data.sleep = { id: 'sleep-a', bedMinute: 1380, wakeMinute: 1920, duration: 540, segments: [] }
  data.day = { mood: 4, energy: null, wellbeing: 6, efficiency: null, note: 'Комментарий А' }
  data.trackers = [
    {
      id: 'symptom-a',
      name: 'Симптом А',
      kind: 'check',
      group: 'symptoms',
      impact: 0,
      scheduleType: 'daily',
      scheduleDays: [],
      time: null,
      unit: null,
      startsOn: '2025-01-01',
      marked: false,
      bool: false,
      number: null,
      available: true,
    },
  ]
  mockToday(data)
  vi.mocked(writeService.submit).mockImplementation(async (op) => {
    if (op.kind === 'day')
      data.day = {
        mood: Number(op.body.mood),
        energy: null,
        wellbeing: Number(op.body.wellbeing),
        efficiency: null,
        note: String(op.body.wellbeing_note),
      }
    if (op.kind === 'entry') data.trackers[0]!.bool = op.body.value_bool === true
    return { pending: false }
  })
  vi.useFakeTimers()
  const w = mount(TodayView, viewOptions)
  await vi.advanceTimersByTimeAsync(0)
  expect(w.find('.health-form').exists()).toBe(false)
  await w.get('.sleep-summary-button').trigger('click')
  await w.get('[aria-label="Самочувствие"]').trigger('click')
  expect(w.find('.health-form').exists()).toBe(false)
  expect(w.find('[data-test-sheet]').exists()).toBe(false)
  await w.get('.health-footer button').trigger('click')
  await w.get('.rating-input input').setValue('7')
  await w.get('.wellbeing-link').trigger('click')
  await w.get('[data-test-sheet] textarea').setValue('Комментарий Б')
  await w.get('[data-test-sheet] input[role=switch]').setValue(true)
  await w.get('[data-test-sheet] button').trigger('click')
  expect(w.find('[data-test-sheet]').exists()).toBe(false)
  expect(w.get('.save-indicator').text()).toBe('черновик')
  expect(w.get('.health-save-button').classes()).toContain('dirty')
  await vi.advanceTimersByTimeAsync(65000)
  expect(writeService.submit).not.toHaveBeenCalled()
  await w.get('.health-save-button').trigger('click')
  await vi.advanceTimersByTimeAsync(0)
  expect(vi.mocked(writeService.submit).mock.calls.map(([op]) => op.kind)).toEqual(['day', 'entry'])
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0].body).toMatchObject({
    mood: 7,
    energy: null,
    efficiency: null,
    wellbeing_note: 'Комментарий Б',
  })
  expect(w.get('.save-indicator').text()).toBe('сохранено')
  expect(w.find('.health-form').exists()).toBe(false)
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:day')).toBeNull()
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:symptoms')).toBeNull()
  w.unmount()
})

it('uses view mode for an imported date selected from the calendar and edit mode for an empty date', async () => {
  const today = snapshot(),
    past = snapshot('2025-01-07')
  past.sleep = {
    id: 'imported-sleep-a',
    bedMinute: 1440,
    wakeMinute: 1920,
    duration: 480,
    segments: [],
  }
  mockToday(today)
  vi.mocked(todayRepository.load).mockImplementation(async (date) =>
    date === past.date ? past : today,
  )
  const w = mount(TodayView, viewOptions)
  await flushPromises()
  expect(w.find('.health-form').exists()).toBe(true)
  await w.get('.date-label').trigger('click')
  await w.findAll('.recent-days button').at(-2)?.trigger('click')
  await flushPromises()
  expect(w.find('.health-form').exists()).toBe(false)
  expect(w.find('.health-summary').exists()).toBe(true)
  await w.get('.return-today').trigger('click')
  await flushPromises()
  expect(w.find('.health-form').exists()).toBe(true)
  expect(writeService.submit).not.toHaveBeenCalled()
  w.unmount()
})

it.each(['Комментарий А', 'Комментарий В'])(
  'keeps the newer comment draft %s when an older Save completes',
  async (latestNote) => {
    const data = snapshot('2025-01-07')
    data.day = { mood: 5, energy: null, wellbeing: null, efficiency: null, note: 'Комментарий А' }
    mockToday(data)
    let finish!: (value: { pending: boolean }) => void
    vi.mocked(writeService.submit).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const { w, vm } = await controller()
    vm.expanded.value = true
    vm.health.note = 'Комментарий Б'
    vm.rememberHealth('day', 'wellbeing_note')
    const saving = vm.saveHealth()
    vm.health.note = latestNote
    vm.rememberHealth('day', 'wellbeing_note')
    data.day.note = 'Комментарий Б'
    finish({ pending: false })
    await saving
    expect(vm.health.note).toBe(latestNote)
    expect(vm.healthDirty.value).toBe(true)
    expect(vm.expanded.value).toBe(true)
    expect(vm.status.value).toBe('draft')
    w.unmount()
  },
)

it.each(['sleep', 'day'])(
  'retains a failed %s part of manual Save and retries only that part',
  async (failedPart) => {
    const data = snapshot('2025-01-07')
    data.sleep = { id: 'sleep-a', bedMinute: 1380, wakeMinute: 1920, duration: 540, segments: [] }
    data.day = { mood: 5, energy: null, wellbeing: null, efficiency: null, note: '' }
    mockToday(data)
    vi.mocked(writeService.submit).mockImplementation(async (op) => {
      if (op.kind === failedPart) throw new Error('Не удалось сохранить')
      if (op.kind === 'sleep')
        data.sleep = { ...data.sleep!, bedMinute: Number(op.body.bed_minute) }
      if (op.kind === 'day') data.day!.mood = Number(op.body.mood)
      return { pending: false }
    })
    const { w, vm } = await controller()
    vm.expanded.value = true
    vm.health.bedMinute = 1410
    vm.rememberHealth('sleep')
    vm.health.mood = 8
    vm.rememberHealth('day', 'mood')
    await vm.saveHealth()
    expect(vm.healthDirty.value).toBe(true)
    expect(vm.status.value).toBe('draft')
    expect(vm.expanded.value).toBe(true)
    expect(vm.error.value).toContain('сохран')
    vi.mocked(writeService.submit).mockImplementation(async (op) => {
      if (op.kind === 'sleep')
        data.sleep = { ...data.sleep!, bedMinute: Number(op.body.bed_minute) }
      if (op.kind === 'day') data.day!.mood = Number(op.body.mood)
      return { pending: false }
    })
    await vm.saveHealth()
    expect(vi.mocked(writeService.submit).mock.calls.map(([op]) => op.kind)).toEqual([
      'sleep',
      'day',
      failedPart,
    ])
    expect(vm.status.value).toBe('saved')
    expect(vm.expanded.value).toBe(false)
    w.unmount()
  },
)

it('keeps a newer draft across reload while an older explicit Save is queued offline', async () => {
  const data = snapshot('2025-01-07')
  data.day = { mood: 5, energy: null, wellbeing: null, efficiency: null, note: 'Комментарий А' }
  mockToday(data)
  vi.mocked(writeService.submit).mockResolvedValue({ pending: true })
  const first = await controller()
  first.vm.health.note = 'Комментарий Б'
  first.vm.rememberHealth('day', 'wellbeing_note')
  await first.vm.saveHealth()
  first.vm.health.note = 'Комментарий А'
  first.vm.rememberHealth('day', 'wellbeing_note')
  first.w.unmount()
  vi.mocked(writeService.flush).mockResolvedValue({ pending: true, errors: new Map() })
  const second = await controller()
  expect(second.vm.healthDirty.value).toBe(true)
  expect(second.vm.health.note).toBe('Комментарий А')
  data.day.note = 'Комментарий Б'
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  await second.vm.reconnect()
  expect(second.vm.healthDirty.value).toBe(true)
  expect(second.vm.health.note).toBe('Комментарий А')
  expect(writeService.submit).toHaveBeenCalledTimes(1)
  second.w.unmount()
})
