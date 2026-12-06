import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { authRepository, todayRepository, writeService, BackendPendingError } from '@/api'
import { useToday } from './useToday'
import { snapshot } from './testing/fixtures'
import TaskList from './components/TaskList.vue'
import TodayView from './TodayView.vue'
import { mockToday, controller, viewOptions } from './testing/harness'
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
  expect(vm.error.value).toContain('Ещё → Неотправленные записи')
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

it('opens the requested Today date from the Overview link without writing', async () => {
  mockToday(snapshot())
  const w = mount(TodayView, { ...viewOptions, props: { date: '2025-01-07' } })
  await flushPromises()
  expect(todayRepository.load).toHaveBeenCalledWith('2025-01-07')
  expect(w.get('.today-heading').text()).toContain('7 января')
  expect(writeService.submit).not.toHaveBeenCalled()
  w.unmount()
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
