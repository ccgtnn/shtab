import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { authRepository, todayRepository, trackerDashboardRepository, writeService, type Tracker, type TrackerCell, type TrackerStats } from '@/api'
import TrackersView from './TrackersView.vue'
import { snapshot } from './testing/fixtures'
import { cellColor, gridRange, streakText } from './trackerDashboardPresentation'
import { shiftIsoDate as dateShift } from '@/shared'
vi.mock('@/api', async original => ({ ...await original<typeof import('@/api')>(), authRepository: { session: vi.fn() }, todayRepository: { load: vi.fn(), trackers: vi.fn() }, trackerDashboardRepository: { discipline: vi.fn(), stats: vi.fn(), grid: vi.fn() }, writeService: { flush: vi.fn(), submit: vi.fn() } }))
const wrappers: { unmount: () => void }[] = []
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.useRealTimers(); vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear() })
let metadata: Tracker[], stats: TrackerStats[], grids: Map<string, TrackerCell[]>
const options = { global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, Sheet: { props: ['open','title'], template: '<section v-if="open"><h2>{{ title }}</h2><slot /></section>' } } } }
function setupTrackers(impacts: number[] = [0,-1,2], kind: Tracker['kind'] = 'check') {
  metadata = impacts.map((impact,n) => ({ id: `tracker-${n}`, name: `Привычка ${n}`, group: 'habits', kind, impact, scheduleType: 'daily', scheduleDays: [], startsOn: '2024-01-01', unit: kind === 'check' ? null : 'ед', time: null, marked: false, bool: null, number: kind === 'check' ? null : 10, available: true }))
  stats = metadata.map(t => ({ id: t.id, name: t.name, group: t.group, kind: t.kind, impact: t.impact, dueDays: 7, doneDays: 3, missedDays: 1, unmarkedDays: 3, currentStreak: t.impact === 0 ? null : 3, bestStreak: t.impact === 0 ? null : 5 }))
  const dates = gridRange('2025-01-08')
  grids = new Map(metadata.map(t => [t.id, Array.from({ length: 84 }, (_,n): TrackerCell => { const date = dateShift(dates.from,n); return { date, entryId: `entry-${t.id}-${date}`, due: true, state: date > '2025-01-08' ? 'future' : kind === 'check' ? 'unmarked' : 'done', bool: null, number: kind === 'check' ? null : 10, note: '' } })]))
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'user-a' })
  vi.mocked(todayRepository.load).mockResolvedValue({ ...snapshot(), trackers: metadata })
  vi.mocked(todayRepository.trackers).mockResolvedValue(metadata)
  vi.mocked(trackerDashboardRepository.discipline).mockImplementation(async days => ({ score: 75, helpfulRatio: 0.8, harmfulRatio: 0.125, days }))
  vi.mocked(trackerDashboardRepository.stats).mockImplementation(async () => stats)
  vi.mocked(trackerDashboardRepository.grid).mockImplementation(async id => grids.get(id) ?? [])
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockImplementation(async op => {
    const row = grids.get(String(op.body.tracker_id))?.find(c => c.date === op.date)
    if (row) { row.bool = typeof op.body.value_bool === 'boolean' ? op.body.value_bool : null; row.number = typeof op.body.value_num === 'number' ? op.body.value_num : null; row.state = op.kind === 'entry_clear' ? 'unmarked' : row.bool === false ? 'missed' : 'done' }
    return { pending: false }
  })
}
beforeEach(() => setupTrackers())
it('uses distinct state colors and numeric min/max only as a visual scale', () => {
  const cell: TrackerCell = { date:'2025-01-08', due:true, state:'done', bool:true, number:null, note:'' }
  expect(cellColor(cell,'pills',[])).toBe('var(--green)')
  expect(cellColor({ ...cell, state:'missed' },'habits',[])).toBe('var(--tracker-missed)')
  expect(cellColor({ ...cell, state:'unmarked' },'habits',[])).toBe('transparent')
  expect(cellColor({ ...cell, state:'not_due' },'habits',[])).toBe('var(--tracker-not-due)')
  expect(cellColor({ ...cell, state:'future' },'habits',[])).toBe('transparent')
  expect(cellColor({ ...cell, number:0 },'body',[0,10])).not.toBe(cellColor({ ...cell, number:10 },'body',[0,10]))
})
it('uses SQL streaks for positive/negative influence and omits neutral streak text', () => {
  expect(streakText(stats[0]!)).toBe('')
  expect(streakText(stats[1]!)).toBe('3 дней без')
  expect(streakText(stats[2]!)).toBe('🔥 3 дней подряд')
})
it('shows discipline and all influence kinds, hides future cells, and edits a past day via existing entry writes', async () => {
  const w = mount(TrackersView,options); wrappers.push(w); await flushPromises()
  expect(w.get('.discipline-score').text()).toBe('75')
  expect(w.get('.discipline-ratios').text()).toContain('полезные 80%, вредные 13%')
  expect(w.findAll('.tracker-series')).toHaveLength(2)
  expect(w.find('[data-date="2025-01-09"]').exists()).toBe(false)
  const harmful = w.findAll('.tracker-stat-card')[1]!
  await harmful.get('[data-date="2025-01-07"]').trigger('click'); await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({ kind:'entry', date:'2025-01-07', body:{ tracker_id:'tracker-1', value_bool:true } })
  await harmful.get('[data-date="2025-01-07"]').trigger('click'); await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[1]?.[0].body.value_bool).toBe(false)
  await w.findAll('.discipline-period button')[1]!.trigger('click'); await flushPromises()
  expect(trackerDashboardRepository.discipline).toHaveBeenLastCalledWith(30)
  expect(trackerDashboardRepository.stats).toHaveBeenLastCalledWith('2024-12-10','2025-01-08')
  expect(w.get('header a').text()).toBe('Настроить')
})
it('retains an offline numeric draft with its selected date', async () => {
  setupTrackers([0],'number'); vi.mocked(writeService.submit).mockResolvedValue({ pending:true })
  const w = mount(TrackersView,options); wrappers.push(w); await flushPromises()
  await w.get('[data-date="2025-01-08"]').trigger('click')
  expect(w.get('input[type=number]').element).toHaveProperty('value','10')
  await w.get('input[type=number]').setValue('12.5'); await w.get('form').trigger('submit'); await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({ kind:'entry', date:'2025-01-08', body:{ tracker_id:'tracker-0', value_num:12.5 } })
  expect(localStorage.getItem('shtab:draft:user-a:tracker-value:2025-01-08:tracker-0')).toContain('12.5')
  expect(w.find('form').exists()).toBe(true)
})
it('can clear a numeric mark and shows the null discipline hint', async () => {
  setupTrackers([1],'number')
  vi.mocked(trackerDashboardRepository.discipline).mockResolvedValue({ score:null, helpfulRatio:1, harmfulRatio:0, days:7 })
  const w = mount(TrackersView,options); wrappers.push(w); await flushPromises()
  expect(w.text()).toContain('Добавьте полезные трекеры')
  await w.get('[data-date="2025-01-08"]').trigger('click')
  await w.findAll('button').find(b => b.text() === 'Снять отметку')!.trigger('click'); await flushPromises()
  expect(vi.mocked(writeService.submit).mock.calls[0]?.[0]).toMatchObject({ kind:'entry_clear', date:'2025-01-08', body:{ tracker_id:'tracker-0' } })
})

it('ignores an older grid response after a newer grid request', async () => {
  const { useTrackerDashboard } = await import('./useTrackerDashboard')
  let vm!: ReturnType<typeof useTrackerDashboard>
  const w = mount({ setup() { vm = useTrackerDashboard(); return () => null } })
  wrappers.push(w); await flushPromises()
  const old = grids.get('tracker-0')!
  const fresh = old.map(cell => ({ ...cell, note: 'new' }))
  let resolve!: (cells: TrackerCell[]) => void
  vi.mocked(trackerDashboardRepository.grid).mockImplementationOnce(() => new Promise(done => { resolve = done })).mockResolvedValueOnce(fresh)
  const first = vm.loadGrid('tracker-0')
  await vm.loadGrid('tracker-0')
  resolve(old); await first
  expect(vm.grids.value.get('tracker-0')).toEqual(fresh)
})
it('reloads cached grids when explicitly refreshing server data', async () => {
  const { useTrackerDashboard } = await import('./useTrackerDashboard')
  let vm!: ReturnType<typeof useTrackerDashboard>
  const w = mount({ setup() { vm = useTrackerDashboard(); return () => null } })
  wrappers.push(w); await flushPromises()
  const fresh = grids.get('tracker-0')!.map(cell => ({ ...cell, note: 'remote change' }))
  grids.set('tracker-0', fresh)
  await vm.refresh(true)
  expect(vm.grids.value.get('tracker-0')).toEqual(fresh)
})

it('checks SQL availability each minute but reloads grids only every five minutes', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const { useTrackerDashboard } = await import('./useTrackerDashboard')
  let vm!: ReturnType<typeof useTrackerDashboard>
  const w = mount({ setup() { vm = useTrackerDashboard(); return () => null } })
  wrappers.push(w); await flushPromises()
  expect(trackerDashboardRepository.grid).toHaveBeenCalledTimes(3)
  vi.mocked(todayRepository.load).mockResolvedValue({ ...snapshot(), trackers: metadata.map(t => ({ ...t, group: 'pills', available: false })) })
  await vi.advanceTimersByTimeAsync(60_000); await flushPromises()
  expect(vm.locked('tracker-0', vm.today.value)).toBe(true)
  expect(todayRepository.load).toHaveBeenCalledTimes(2)
  expect(todayRepository.trackers).toHaveBeenCalledTimes(1)
  expect(trackerDashboardRepository.grid).toHaveBeenCalledTimes(3)
  expect(trackerDashboardRepository.stats).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(4 * 60_000); await flushPromises()
  expect(todayRepository.load).toHaveBeenCalledTimes(6)
  expect(todayRepository.trackers).toHaveBeenCalledTimes(2)
  expect(trackerDashboardRepository.grid).toHaveBeenCalledTimes(6)
  expect(trackerDashboardRepository.stats).toHaveBeenCalledTimes(2)
})
it('refreshes all grids immediately when the SQL logical day changes', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const { useTrackerDashboard } = await import('./useTrackerDashboard')
  let vm!: ReturnType<typeof useTrackerDashboard>
  const w = mount({ setup() { vm = useTrackerDashboard(); return () => null } })
  wrappers.push(w); await flushPromises()
  const next = dateShift(vm.today.value, 1)
  vi.mocked(todayRepository.load).mockResolvedValue({ ...snapshot(), today: next, date: next, trackers: metadata })
  await vi.advanceTimersByTimeAsync(60_000); await flushPromises()
  expect(vm.today.value).toBe(next)
  expect(trackerDashboardRepository.grid).toHaveBeenCalledTimes(6)
  expect(trackerDashboardRepository.stats).toHaveBeenCalledTimes(2)
  expect(trackerDashboardRepository.grid).toHaveBeenLastCalledWith('tracker-2', gridRange(next).from, gridRange(next).to)
})
