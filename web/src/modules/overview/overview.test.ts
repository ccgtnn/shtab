import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { overviewRepository, type OverviewDay, type TodaySnapshot } from '@/api'
import OverviewView from './OverviewView.vue'
import DayDetail from './DayDetail.vue'
import { calendarCells, dayColor } from './presentation'
vi.mock('@/api', async original => ({ ...await original<typeof import('@/api')>(), overviewRepository: { clock: vi.fn(), days: vi.fn(), day: vi.fn() } }))
const wrappers: { unmount: () => void }[] = []
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.clearAllMocks(); localStorage.clear() })
const options = { global: { stubs: { OverviewCharts: true, Sheet: { props: ['open', 'title'], template: '<section v-if="open"><h2>{{ title }}</h2><slot /></section>' }, RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' } } } }
function row(date = '2025-01-07'): OverviewDay {
  return { date, efficiency: 8, mood: 4, energy: null, wellbeing: null, hasNotes: true, bedLocal: '23:15:00', wakeLocal: '07:15:00', sleepMinutes: 480, sleepScore: 10, rings: { tasks: 0.75, sleep: 1, pills: 0, trackers: 0 }, actionsGood: 1, actionsBad: 0 }
}
function detail(): TodaySnapshot {
  return { date: '2025-01-07', today: '2025-01-08', serverNow: '2025-01-08T12:00:00Z', localTime: '12:00:00', ratingsAvailable: true,
    settings: { timezone: 'UTC', boundary: 4, targetBedtime: '23:00' },
    day: { mood: 4, energy: 5, wellbeing: 6, efficiency: 8, notes: 'Заметка А\nСтрока Б', note: 'Комментарий В\nСтрока Г' },
    sleep: { id: 'sleep-a', bedMinute: 1395, wakeMinute: 1875, duration: 480, segments: [] }, mainTaskDone:false, rings: { tasks: 0.75, sleep: 1, pills: 0, trackers: 0 },
    trackers: [-1, 0, 1].map((impact, n) => ({ id: `tracker-${n}`, name: `Привычка ${n}`, kind: 'check', group: 'other', impact, scheduleType: 'daily', scheduleDays: [], time: null, unit: null, startsOn: '2025-01-01', marked: true, bool: n !== 1, number: null, available: true, note: `Отметка ${n}` })),
    tasks: [], inbox: [], actions: [{ id: 'action-a', text: 'Действие А', kind: 'good', time: '09:30:00', minute: 570 }], actionAxisEnd: 1680 }
}
beforeEach(() => {
  vi.mocked(overviewRepository.clock).mockResolvedValue({ today: '2025-01-08' })
  vi.mocked(overviewRepository.days).mockResolvedValue([row()])
  vi.mocked(overviewRepository.day).mockResolvedValue(detail())
})
it('opens a chart day outside the visible calendar month using the same detail sheet', async () => {
  const w = mount(OverviewView, options); wrappers.push(w); await flushPromises()
  const external = { ...row('2024-12-20'), sleepScore: 9.3 }
  w.findComponent({ name: 'OverviewCharts' }).vm.$emit('select', external)
  await flushPromises()
  expect(overviewRepository.day).toHaveBeenCalledWith('2024-12-20')
  expect(w.text()).toContain('9,3 / 10')
  expect(w.get('.overview-open-day').attributes('data-to')).toBe(JSON.stringify({ path: '/today', query: { date: '2024-12-20' } }))
})
it('interpolates the display scale, preserves sleep zero, and renders empty days neutrally', () => {
  expect(dayColor(null, 'mood')).toBe('var(--overview-empty)')
  expect(dayColor(Number.NaN, 'mood')).toBe('var(--overview-empty)')
  expect(dayColor(1, 'mood')).toContain('var(--overview-low) 100%')
  expect(dayColor(5.5, 'mood')).toContain('var(--overview-middle) 100%')
  expect(dayColor(10, 'mood')).toContain('var(--overview-high) 100%')
  expect(dayColor(0, 'sleepScore')).toContain('var(--overview-low) 100%')
  expect(dayColor(0, 'sleepScore')).not.toBe(dayColor(null, 'sleepScore'))
  expect(dayColor(4, 'mood')).not.toBe(dayColor(5, 'mood'))
})
it('starts weeks on Monday and reserves six rows including leap February', () => {
  expect(calendarCells('2025-01-01')).toHaveLength(42)
  expect(calendarCells('2025-01-01').slice(0, 3)).toEqual([null, null, '2025-01-01'])
  expect(calendarCells('2024-02-01').filter(Boolean)).toHaveLength(29)
})
it('switches month ranges, persists the metric, marks Today, and disables future days', async () => {
  const w = mount(OverviewView, options); wrappers.push(w); await flushPromises()
  expect(overviewRepository.days).toHaveBeenLastCalledWith('2025-01-01', '2025-01-31')
  expect(w.get('[data-date="2025-01-08"]').attributes('aria-current')).toBe('date')
  expect(w.get('[data-date="2025-01-09"]').attributes('disabled')).toBeDefined()
  expect(w.find('[data-date="2025-01-07"] .overview-note-dot').exists()).toBe(true)
  const mood = w.findAll('.overview-metrics button').find(b => b.text() === 'Настроение')!
  await mood.trigger('click')
  expect(localStorage.getItem('shtab:overview:metric')).toBe('mood')
  await w.get('[aria-label="Предыдущий месяц"]').trigger('click'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenLastCalledWith('2024-12-01', '2024-12-31')
  await w.get('[aria-label="Следующий месяц"]').trigger('click'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenLastCalledWith('2025-01-01', '2025-01-31')
  w.unmount(); wrappers.pop()
  const next = mount(OverviewView, options); wrappers.push(next); await flushPromises()
  expect(next.findAll('.overview-metrics button').find(b => b.text() === 'Настроение')?.attributes('aria-pressed')).toBe('true')
})
it('opens the day with both multiline notes, all impact groups and a dated Today link', async () => {
  const w = mount(OverviewView, options); wrappers.push(w); await flushPromises()
  await w.get('[data-date="2025-01-07"]').trigger('click'); await flushPromises()
  expect(overviewRepository.day).toHaveBeenCalledWith('2025-01-07')
  expect(w.get('[data-test="day-notes"] .overview-note').text()).toBe('Заметка А\nСтрока Б')
  expect(w.get('[data-test="wellbeing-note"] .overview-note').text()).toBe('Комментарий В\nСтрока Г')
  expect(w.text()).toContain('Вредный'); expect(w.text()).toContain('Нейтральный'); expect(w.text()).toContain('Полезный')
  expect(w.text()).toContain('Отметка 0'); expect(w.text()).toContain('Отметка 1')
  expect(w.text()).toContain('10 / 10'); expect(w.text()).toContain('8 ч 0 мин')
  expect(w.get('.overview-open-day').attributes('data-to')).toBe(JSON.stringify({ path: '/today', query: { date: '2025-01-07' } }))
})
it('keeps a loading placeholder and shows recoverable empty and error states', async () => {
  vi.mocked(overviewRepository.days).mockResolvedValue([])
  const w = mount(OverviewView, options); wrappers.push(w); await flushPromises()
  expect(w.text()).toContain('пока нет данных')
  expect(w.findAll('.overview-day, .overview-day-blank')).toHaveLength(42)
  const d = mount(DayDetail, { ...options, props: { date: '2025-01-07', snapshot: null, overview: null, loading: true, error: '' } }); wrappers.push(d)
  expect(d.get('[role="status"]').text()).toBe('Загружаю день…')
  await d.setProps({ loading: false, error: 'Нет подключения' })
  await d.get('button').trigger('click')
  expect(d.emitted('retry')).toHaveLength(1)
})

it('loads just the old weight date outside the calendar and retries a failed detail request', async () => {
  const w = mount(OverviewView, options); wrappers.push(w); await flushPromises()
  const date = '2024-10-10'
  vi.mocked(overviewRepository.days).mockResolvedValue([row(date)])
  vi.mocked(overviewRepository.day).mockRejectedValueOnce(new Error('Нет подключения')).mockResolvedValue({ ...detail(), date })
  const charts = w.findComponent({ name: 'OverviewCharts' })
  charts.vm.$emit('select', date)
  await flushPromises()
  expect(overviewRepository.day).toHaveBeenLastCalledWith(date)
  expect(overviewRepository.days).toHaveBeenLastCalledWith(date, date)
  expect(w.text()).toContain('Нет подключения')
  await w.get('.overview-detail-placeholder button').trigger('click'); await flushPromises()
  expect(overviewRepository.day).toHaveBeenCalledTimes(2)
  expect(w.text()).toContain('10 / 10')
  expect(w.get('.overview-open-day').attributes('data-to')).toBe(JSON.stringify({ path: '/today', query: { date } }))
  charts.vm.$emit('select', '2025-06-01')
  await flushPromises()
  expect(overviewRepository.day).toHaveBeenCalledTimes(2)
})
it('refreshes the calendar score and open detail when sleep goals change',async()=>{
 const w=mount(OverviewView,options);wrappers.push(w);await flushPromises()
 await w.get('[data-date="2025-01-07"]').trigger('click');await flushPromises()
 expect(w.text()).toContain('10 / 10')
 vi.mocked(overviewRepository.days).mockResolvedValue([{...row(),sleepScore:6}])
 const {notifySleepChanged}=await import('@/shared');notifySleepChanged();await flushPromises()
 expect(w.text()).toContain('6 / 10')
 expect(overviewRepository.day).toHaveBeenCalledTimes(2)
})
