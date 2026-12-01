import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { overviewRepository, type OverviewDay } from '@/api'
import OverviewCharts from './OverviewCharts.vue'
import { shiftIsoDate as shiftDay } from '@/shared'
vi.mock('@/api', async original => ({ ...await original<typeof import('@/api')>(), overviewRepository: { days: vi.fn(), weight: vi.fn(), averages: vi.fn(), sleep: vi.fn() } }))
const wrappers: { unmount: () => void }[] = []
const clipboardDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard')
afterEach(() => {
  wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear()
  if (clipboardDescriptor) Object.defineProperty(globalThis.navigator, 'clipboard', clipboardDescriptor)
  else Reflect.deleteProperty(globalThis.navigator, 'clipboard')
})
const rows: OverviewDay[] = Array.from({ length: 30 }, (_, index) => ({ date: shiftDay('2025-01-01', index), mood: 5, energy: null, wellbeing: 6, efficiency: null,
  sleepScore: index === 0 ? 0 : 8, hasNotes: false, bedLocal: '23:15:00', wakeLocal: '07:15:00', sleepMinutes: 480,
  rings: { tasks: 0, sleep: 1, pills: 0, trackers: 0 }, actionsGood: 2, actionsBad: 1 }))
beforeEach(() => {
  vi.mocked(overviewRepository.days).mockResolvedValue(rows)
  vi.mocked(overviewRepository.weight).mockResolvedValue({ trackerId: 'tracker-a', target: 80, points: [{ date: '2025-01-20', value: 90 }], trendKgPerWeek: null, forecastDate: null, trendLine: null })
  vi.mocked(overviewRepository.averages).mockResolvedValue({ mood: 5, energy: null, wellbeing: 6, efficiency: null, bedtime: 1395, sleepScore: 8, sleepMinutes: 480, counts: { mood: 30, energy: 0, wellbeing: 30, efficiency: 0, sleepScore: 30, sleepMinutes: 30, bedtime: 30 } })
  vi.mocked(overviewRepository.sleep).mockImplementation(async date => ({ id: `sleep-${date}`, bedMinute: 1395, wakeMinute: 1875, duration: 480, segments: [{ from: 1395, to: 1875, tone: 'green' }] }))
})
const options = { global: { stubs: { LineChart: { props: ['series', 'labels', 'values'], template: '<div data-plot />' }, RouterLink: { template: '<a><slot /></a>' } } } }
it('loads at most 400 days once, reuses data across chips/periods, and expands the sleep ribbon in order', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  expect(overviewRepository.days).toHaveBeenCalledWith('2023-12-28', '2025-01-30')
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(14)
  expect(w.findAll('.sleep-ribbon-date')[0]?.text()).toBe('30.01')
  expect(w.get('.chart-averages').text()).toContain('Оценка сна8')
  expect(w.get('.overview-sleep-means').text()).toMatch(/Средняя оценка\s*8/)
  expect(w.get('.overview-sleep-means').text()).toContain('8 ч 0 мин')
  await w.get('.chart-more').trigger('click'); await flushPromises()
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(28)
  await w.get('select[aria-label="Период графиков"]').setValue('7'); await flushPromises()
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(7)
  expect(overviewRepository.averages).toHaveBeenLastCalledWith('2025-01-24', '2025-01-30')
  await w.findAll('.chart-chip')[0]!.trigger('click')
  expect(JSON.parse(localStorage.getItem('shtab:overview:lines')!)).not.toContain('mood')
  expect(overviewRepository.days).toHaveBeenCalledOnce()
  await w.findAll('.sleep-ribbon-date')[0]!.trigger('click')
  expect(w.emitted('select')?.[0]?.[0]).toMatchObject({ date: '2025-01-30' })
})
it('copies only after AI is pressed and reports success while keeping clipboard failure recoverable', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText } })
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises(); expect(writeText).not.toHaveBeenCalled()
  const ai = w.findAll('button').find(button => button.text() === 'AI')!
  await ai.trigger('click'); await flushPromises()
  expect(writeText.mock.calls[0]?.[0]).toContain('Проанализируй мои показатели')
  expect(writeText.mock.calls[0]?.[0]).toContain('Настроение: 5')
  expect(w.get('.toast').text()).toContain('Скопировано')
  writeText.mockRejectedValueOnce(new Error('Clipboard denied'))
  await ai.trigger('click'); await flushPromises()
  expect(w.get('.toast').text()).toContain('Не удалось скопировать')
})
it('shows the weight setup hint and tolerates unsupported SQL averages without inventing a mean', async () => {
  vi.mocked(overviewRepository.weight).mockResolvedValue({ trackerId: null, target: 80, points: [], trendKgPerWeek: null, forecastDate: null, trendLine: null })
  vi.mocked(overviewRepository.averages).mockRejectedValue(new Error('Нет подключения'))
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  expect(w.text()).toContain('Средние временно недоступны')
  expect(w.text()).toContain('тип «Число», группа «Тело», единица «кг»')
  expect(w.text()).not.toContain('Средняя оценка сна пока недоступна')
  expect(w.findAll('.chart-sources button[disabled]')).toHaveLength(3)
})
