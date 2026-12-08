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
  vi.mocked(overviewRepository.sleep).mockImplementation(async (from, to) => new Map(
    Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, index) => {
      const date = shiftDay(from, index)
      return [date, { id: `sleep-${date}`, bedMinute: 1395, wakeMinute: 1875, duration: 480, segments: [{ from: 1395, to: 1875, tone: 'green' }] }] as const
    }),
  ))
})
const options = { global: { stubs: { LineChart: { name: 'LineChart', props: ['series', 'labels', 'values', 'xMin', 'xMax'], template: '<div data-plot />' }, RouterLink: { template: '<a><slot /></a>' } } } }
it('loads only the initial 30 days, reuses shorter ranges and expands the sleep ribbon in order', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  expect(overviewRepository.days).toHaveBeenCalledWith('2025-01-01', '2025-01-30')
  expect(overviewRepository.weight).toHaveBeenCalledWith('2023-12-28', '2025-01-30')
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(14)
  expect(overviewRepository.sleep).toHaveBeenCalledExactlyOnceWith('2025-01-17', '2025-01-30')
  expect(w.findAll('.sleep-ribbon-date')[0]?.text()).toBe('30.01')
  expect(w.get('.chart-averages').text()).toContain('Оценка сна8')
  expect(w.get('.overview-sleep-means').text()).toMatch(/Средняя оценка\s*8/)
  expect(w.get('.overview-sleep-means').text()).toContain('8 ч 0 мин')
  await w.get('.chart-more').trigger('click'); await flushPromises()
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(28)
  expect(overviewRepository.sleep).toHaveBeenCalledTimes(2)
  expect(overviewRepository.sleep).toHaveBeenLastCalledWith('2025-01-03', '2025-01-16')
  await w.get('select[aria-label="Период графиков"]').setValue('7'); await flushPromises()
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(7)
  expect(overviewRepository.sleep).toHaveBeenCalledTimes(2)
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
  expect(w.findAll('select[aria-label="Источник графика"] option[disabled]')).toHaveLength(3)
})

it('keeps source selection in the chart header and marks unavailable sources as soon', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  const source = w.get('select[aria-label="Источник графика"]')
  expect(source.element.parentElement?.classList.contains('chart-main-heading')).toBe(true)
  expect(source.findAll('option').map(option => option.text())).toEqual(['Самочувствие', 'Трекеры · скоро', 'Финансы · скоро', 'Тренировки · скоро'])
  await source.setValue('health')
  expect(source.element).toHaveProperty('value', 'health')
  await source.setValue('finance')
  expect(source.element).toHaveProperty('value', 'health')
  expect(w.find('.chart-health-plot').exists()).toBe(true)
})
it('zooms charts without refetching SQL data and resets health to the whole selected period', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  const zoom = w.findAllComponents({ name: 'RangeSlider' })[0]!
  await zoom.findAll('input')[0]!.setValue(String(Date.parse('2025-01-20T00:00:00Z') / 86400000))
  expect(w.findAll('.actions-ribbon g')).toHaveLength(11)
  const plot = w.findAllComponents({ name: 'LineChart' })[0]!
  expect(plot.props('xMin')).toBe(Date.parse('2025-01-20T00:00:00Z') / 86400000)
  await zoom.get('.range-heading button').trigger('click')
  expect(w.findAll('.actions-ribbon g')).toHaveLength(30)
  expect(overviewRepository.days).toHaveBeenCalledOnce()
  await w.get('select[aria-label="Период графиков"]').setValue('7')
  await flushPromises()
  expect(plot.props('xMin')).toBe(Date.parse('2025-01-24T00:00:00Z') / 86400000)
  expect(plot.props('xMax')).toBe(Date.parse('2025-01-30T00:00:00Z') / 86400000)
})
it('keeps full weight history when the health period changes and expands the viewport to the SQL forecast', async () => {
  vi.mocked(overviewRepository.weight).mockResolvedValue({ trackerId: 'tracker-a', target: 80, points: [{ date: '2025-01-01', value: 90 }, { date: '2025-01-20', value: 89 }], trendKgPerWeek: -1, forecastDate: '2025-06-01', trendLine: { from: { date: '2025-01-01', value: 90 }, to: { date: '2025-01-20', value: 89 } } })
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  const plots = w.findAllComponents({ name: 'LineChart' }), weight = plots[1]!
  expect(weight.props('xMin')).toBe(Date.parse('2025-01-01T00:00:00Z') / 86400000)
  expect(weight.props('xMax')).toBe(Date.parse('2025-02-27T00:00:00Z') / 86400000)
  await w.get('select[aria-label="Период графиков"]').setValue('7'); await flushPromises()
  expect(weight.props('xMin')).toBe(Date.parse('2025-01-01T00:00:00Z') / 86400000)
  await w.findAllComponents({ name: 'RangeSlider' })[1]!.get('.range-heading button').trigger('click')
  expect(weight.props('xMax')).toBe(Date.parse('2025-06-01T00:00:00Z') / 86400000)
  expect(overviewRepository.weight).toHaveBeenCalledOnce()
})

it('loads longer health history only on demand and retains the full weight forecast', async () => {
  vi.mocked(overviewRepository.days).mockImplementation(async (from, to) =>
    Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, index) => ({ ...rows[0]!, date: shiftDay(from, index) })))
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  const period = w.get('select[aria-label="Период графиков"]')
  await period.setValue('90'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenLastCalledWith('2024-11-02', '2025-01-30')
  await period.setValue('7'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenCalledTimes(2)
  await period.setValue('all'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenLastCalledWith('2023-12-28', '2025-01-30')
  await period.setValue('90'); await flushPromises()
  expect(overviewRepository.days).toHaveBeenCalledTimes(3)
  expect(overviewRepository.weight).toHaveBeenCalledOnce()
})

it('emits an old weight date outside the health cache and ignores future forecast dates', async () => {
  vi.mocked(overviewRepository.weight).mockResolvedValue({ trackerId: 'tracker-a', target: 80, points: [{ date: '2024-10-10', value: 90 }], trendKgPerWeek: null, forecastDate: '2025-06-01', trendLine: null })
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  const weight = w.findAllComponents({ name: 'LineChart' })[1]!
  weight.vm.$emit('select', '2024-10-10')
  weight.vm.$emit('select', '2025-06-01')
  expect(w.emitted('select')).toEqual([['2024-10-10']])
  expect(overviewRepository.days).toHaveBeenCalledOnce()
})

it('clears a failed expansion on return to cached health history without refetching weight', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  vi.mocked(overviewRepository.days).mockRejectedValueOnce(new Error('Ошибка расширения'))
  const period = w.get('select[aria-label="Период графиков"]')
  await period.setValue('90'); await flushPromises()
  expect(w.get('.chart-health-plot').text()).toContain('Ошибка расширения')
  expect(w.findAllComponents({ name: 'LineChart' })).toHaveLength(1)
  await period.setValue('7'); await flushPromises()
  expect(w.get('.chart-health-plot').text()).not.toContain('Ошибка расширения')
  expect(w.findAllComponents({ name: 'LineChart' })).toHaveLength(2)
  expect(w.findAll('.sleep-ribbon-date')).toHaveLength(7)
  expect(overviewRepository.days).toHaveBeenCalledTimes(2)
  expect(overviewRepository.weight).toHaveBeenCalledOnce()
})

it('ignores a late expansion error after switching back to the cached period', async () => {
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  let reject!: (error: Error) => void
  vi.mocked(overviewRepository.days).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
  const period = w.get('select[aria-label="Период графиков"]')
  await period.setValue('90'); await flushPromises()
  await period.setValue('30'); await flushPromises()
  reject(new Error('Поздняя ошибка')); await flushPromises()
  expect(w.text()).not.toContain('Поздняя ошибка')
  expect(w.findAllComponents({ name: 'LineChart' })).toHaveLength(2)
  expect(overviewRepository.days).toHaveBeenCalledTimes(2)
})

it('keeps weight errors independent and retries weight without requesting health history again', async () => {
  vi.mocked(overviewRepository.weight).mockRejectedValueOnce(new Error('Нет подключения'))
  const w = mount(OverviewCharts, { ...options, props: { today: '2025-01-30' } }); wrappers.push(w)
  await flushPromises()
  expect(w.text()).toContain('Не удалось загрузить вес.')
  expect(w.findAllComponents({ name: 'LineChart' })).toHaveLength(1)
  await w.get('select[aria-label="Период графиков"]').setValue('7'); await flushPromises()
  expect(w.text()).toContain('Не удалось загрузить вес.')
  expect(overviewRepository.weight).toHaveBeenCalledOnce()
  await w.findAll('button').find(button => button.text() === 'Повторить')!.trigger('click'); await flushPromises()
  expect(w.text()).not.toContain('Не удалось загрузить вес.')
  expect(w.findAllComponents({ name: 'LineChart' })).toHaveLength(2)
  expect(overviewRepository.days).toHaveBeenCalledOnce()
  expect(overviewRepository.weight).toHaveBeenCalledTimes(2)
})
it('invalidates cached sleep bars, averages and score graphs after goal changes',async()=>{
 const w=mount(OverviewCharts,{...options,props:{today:'2025-01-30'}});wrappers.push(w);await flushPromises()
 vi.mocked(overviewRepository.averages).mockResolvedValue({mood:5,energy:null,wellbeing:6,efficiency:null,bedtime:1395,sleepScore:6,sleepMinutes:480,counts:{mood:30,energy:0,wellbeing:30,efficiency:0,sleepScore:30,sleepMinutes:30,bedtime:30}})
 const {notifySleepChanged}=await import('@/shared');notifySleepChanged();await flushPromises()
 expect(overviewRepository.days).toHaveBeenCalledTimes(2)
 expect(overviewRepository.sleep).toHaveBeenCalledTimes(2)
 expect(w.get('.overview-sleep-means').text()).toMatch(/Средняя оценка\s*6/)
})
