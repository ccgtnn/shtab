import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import { todayRepository, writeService } from '@/api'
import { snapshot } from './testing/fixtures'
import { draftsFor } from '@/shared'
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
  data.sleep = { id: 'sleep-a', bedMinute: 1440, wakeMinute: 1980, duration: 480, segments: [] }
  await vm.reconnect()
  expect(
    draftsFor('fictional-user').read('today:2025-01-08:sleep', (v): v is object => !!v),
  ).toBeNull()
  expect(vm.status.value).toBe('saved')
  w.unmount()
})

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

it('refreshes current goals, defaults and server score after settings change without reloading the app',async()=>{
 const data=snapshot();mockToday(data)
 const {w,vm}=await controller()
 data.settings.targetBedtime='22:30';data.settings.targetWake='08:30'
 const {notifySleepChanged}=await import('@/shared');notifySleepChanged();await flushPromises()
 expect(vm.snapshot.value?.settings.targetWake).toBe('08:30')
 expect(vm.health.bedMinute).toBe(1350);expect(vm.health.wakeMinute).toBe(1950)
 w.unmount()
})
