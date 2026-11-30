import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { authRepository, todayRepository, writeService, BackendPendingError } from '@/api'
import { useToday } from './useToday'
import { snapshot } from './testing/fixtures'
import HealthPanel from './components/HealthPanel.vue'
import TaskList from './components/TaskList.vue'
import DayRings from './components/DayRings.vue'
import TodayView from './TodayView.vue'
import { taskForm, trackerForm } from './forms'
vi.mock('@/api', async (original) => {
  const actual = await original<typeof import('@/api')>()
  return {
    ...actual,
    authRepository: { session: vi.fn() },
    todayRepository: { load: vi.fn(), compare: vi.fn() },
    writeService: { submit: vi.fn(), flush: vi.fn() },
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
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
    expect(w.findAll('.ring-fill')[0]?.attributes('stroke-dasharray')).toBe('0.75 1')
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
it('debounces health saves, persists drafts immediately and refuses a future date', async () => {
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
  vm.schedule('day')
  expect(localStorage.getItem('shtab:draft:fictional-user:today:2025-01-07:day')).toContain('7')
  await vi.advanceTimersByTimeAsync(999)
  expect(writeService.submit).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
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
  await add?.trigger('click')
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
