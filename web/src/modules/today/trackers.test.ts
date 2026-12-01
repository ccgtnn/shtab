import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { authRepository, todayRepository, writeService } from '@/api'
import TrackersView from './TrackersView.vue'
import { snapshot } from './testing/fixtures'
vi.mock('@/api', async (original) => ({
  ...(await original<typeof import('@/api')>()),
  authRepository: { session: vi.fn() },
  todayRepository: { load: vi.fn(), compare: vi.fn(), runningTasks: vi.fn() },
  writeService: { flush: vi.fn(), submit: vi.fn() },
}))
afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})
it('lets neutral and harmful trackers be marked on the Trackers page', async () => {
  const data = snapshot()
  data.trackers = [0, -1].map((impact, i) => ({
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
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'user-a' })
  vi.mocked(todayRepository.load).mockResolvedValue(data)
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockImplementation(async (op) => {
    const tracker = data.trackers.find((t) => t.id === op.body.tracker_id)
    if (tracker) tracker.bool = op.body.value_bool === true
    return { pending: false }
  })
  const w = mount(TrackersView, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, Sheet: true } },
  })
  await flushPromises()
  const inputs = w.findAll('input[type=checkbox]')
  expect(inputs).toHaveLength(2)
  await inputs[1]?.setValue(true)
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'entry',
    body: { tracker_id: 'tracker-1', value_bool: true },
  })
  expect((w.get('[aria-label="Привычка 1"]').element as HTMLInputElement).checked).toBe(true)
  w.unmount()
})

it('accepts numeric neutral tracker values and retains a draft while offline', async () => {
  const data = snapshot()
  data.trackers = [
    {
      id: 'number-a',
      name: 'Число А',
      group: 'other',
      kind: 'number',
      impact: 0,
      scheduleType: 'daily',
      scheduleDays: [],
      startsOn: '2025-01-01',
      unit: 'ед',
      time: null,
      marked: false,
      bool: null,
      number: 10,
      available: true,
    },
  ]
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'user-a' })
  vi.mocked(todayRepository.load).mockResolvedValue(data)
  vi.mocked(todayRepository.runningTasks).mockResolvedValue([])
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: true })
  const w = mount(TrackersView, {
    global: {
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
        Sheet: { props: ['open'], template: '<section v-if="open"><slot /></section>' },
      },
    },
  })
  await flushPromises()
  await w.get('[aria-label="Значение: Число А"]').trigger('click')
  await w.get('input[type=number]').setValue('12.5')
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({
    kind: 'entry',
    body: { tracker_id: 'number-a', value_num: 12.5 },
  })
  expect(localStorage.getItem('shtab:draft:user-a:tracker-value:2025-01-08:number-a')).toContain(
    '12.5',
  )
  expect(w.find('form').exists()).toBe(true)
  w.unmount()
})
