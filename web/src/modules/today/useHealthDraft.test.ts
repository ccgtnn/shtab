import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import { todayRepository, writeService } from '@/api'
import { snapshot } from './testing/fixtures'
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
