import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { overviewRepository, type OverviewDay, type WeightOverview } from '@/api'
import { shiftIsoDate } from '@/shared'
import OverviewCharts from './OverviewCharts.vue'
vi.mock('@/api', async original => ({ ...await original<typeof import('@/api')>(), overviewRepository: { days: vi.fn(), weight: vi.fn(), averages: vi.fn(), sleep: vi.fn() } }))
// jsdom has no canvas context. Keep every Vue component real; replace only the canvas engine.
vi.mock('chart.js', () => ({ Chart: class {
  static register() {}
  data: unknown; options: unknown
  constructor(_canvas: unknown, config: { data: unknown; options: unknown }) { this.data = config.data; this.options = config.options }
  update() {}
  destroy() {}
}, LineController: {}, LineElement: {}, PointElement: {}, LinearScale: {}, Tooltip: {} }))
const wrappers: { unmount: () => void }[] = []
const rows: OverviewDay[] = Array.from({ length: 30 }, (_, i) => ({ date: shiftIsoDate('2025-01-01', i), mood: i % 4 ? 6 : null, energy: i % 3 ? 5 : null, wellbeing: 7, efficiency: null, sleepScore: i % 5 ? 8 : null, hasNotes: false, bedLocal: i % 5 ? '23:00:00' : null, wakeLocal: i % 5 ? '07:00:00' : null, sleepMinutes: i % 5 ? 480 : null, rings: { tasks: 0, sleep: 1, pills: 0, trackers: 0 }, actionsGood: 1, actionsBad: 0 }))
const weight: WeightOverview = { trackerId: 'tracker-a', target: 80, points: [{ date: '2025-01-02', value: 90 }, { date: '2025-01-20', value: 89 }], trendKgPerWeek: -0.4, forecastDate: '2025-06-01', trendLine: { from: { date: '2025-01-02', value: 90.1 }, to: { date: '2025-01-20', value: 89.1 } } }
beforeEach(() => {
  vi.mocked(overviewRepository.days).mockResolvedValue(rows)
  vi.mocked(overviewRepository.weight).mockResolvedValue(weight)
  vi.mocked(overviewRepository.averages).mockResolvedValue({ mood: 6, energy: 5, wellbeing: 7, efficiency: null, bedtime: 1380, sleepScore: 8, sleepMinutes: 480, counts: { mood: 22, energy: 20, wellbeing: 30, efficiency: 0, bedtime: 24, sleepScore: 24, sleepMinutes: 24 } })
  vi.mocked(overviewRepository.sleep).mockResolvedValue(new Map(rows.filter(row => row.bedLocal != null).map(row => [row.date, { id: 'sleep-a', bedMinute: 1380, wakeMinute: 1860, duration: 480, segments: [{ from: 1380, to: 1860, tone: 'green' }] }])))
})
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear() })
function render(today: string) {
  const errors: unknown[] = []
  const consoleError = vi.spyOn(globalThis.console, 'error').mockImplementation(() => {})
  const w = mount(OverviewCharts, { props: { today }, global: { plugins: [createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })], config: { errorHandler: error => { errors.push(error) } } } })
  wrappers.push(w)
  return { w, errors, consoleError }
}
it('mounts all real chart components across the initial empty date and asynchronous clock/data arrival', async () => {
  const { w, errors, consoleError } = render('')
  expect(errors).toEqual([])
  expect(consoleError).not.toHaveBeenCalled()
  expect(w.text()).toContain('График')
  await w.setProps({ today: '2025-01-30' }); await flushPromises()
  expect(errors).toEqual([])
  expect(consoleError).not.toHaveBeenCalled()
  expect(w.findAll('canvas')).toHaveLength(2)
  expect(w.findAll('.range-slider')).toHaveLength(2)
  expect(w.text()).toContain('Сон')
})
it.each([null, { ...weight, points: [], trendLine: null, forecastDate: null }])('renders safely with missing weight and empty days: %j', async emptyWeight => {
  vi.mocked(overviewRepository.days).mockResolvedValue([])
  if (emptyWeight === null) vi.mocked(overviewRepository.weight).mockReturnValue(new Promise<WeightOverview>(() => {}))
  else vi.mocked(overviewRepository.weight).mockResolvedValue(emptyWeight)
  const { w, errors, consoleError } = render('2025-01-30')
  expect(errors).toEqual([])
  await flushPromises()
  expect(errors).toEqual([])
  expect(consoleError).not.toHaveBeenCalled()
  expect(w.text()).toContain('График')
  expect(w.text()).toContain(emptyWeight === null ? 'Загружаю вес' : 'Взвешиваний пока нет')
})
