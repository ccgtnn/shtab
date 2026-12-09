import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { todayRepository } from '@/api'
import { snapshot } from '../testing/fixtures'
import HealthPanel from './HealthPanel.vue'
import TaskList from './TaskList.vue'
import DayRings from './DayRings.vue'
import ActiveTimer from './ActiveTimer.vue'
import DateSelector from './DateSelector.vue'
import { taskForm } from '../forms'
import { health } from '../testing/harness'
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
      weight: 1, main: false,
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
            weight: 1, main: true,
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
  })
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
    weight: 1, main: false,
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
