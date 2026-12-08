import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import LineChart from './LineChart.vue'
import SleepBar from './SleepBar.vue'
const spies = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), destroy: vi.fn() }))
vi.mock('chart.js', () => ({
  Chart: class {
    static register() {}
    data: unknown; options: unknown
    scales = { x: { getValueForPixel: (x: number) => x } }
    constructor(_canvas: unknown, config: { data: unknown; options: unknown }) {
      this.data = config.data; this.options = config.options; spies.create(this, config)
    }
    update(mode: string) { spies.update(mode) }
    destroy() { spies.destroy() }
  }, LineController: {}, LineElement: {}, PointElement: {}, LinearScale: {}, Tooltip: {},
}))
afterEach(() => vi.clearAllMocks())
it('keeps a single Chart instance, updates without animation and leaves null gaps intact', async () => {
  const series = [{ id: 'mood', label: 'Настроение', tone: 'yellow' as const, points: [{ x: 1, y: 7 }, { x: 2, y: null }, { x: 3, y: 5 }] }]
  const w = mount(LineChart, { props: { title: 'Показатели А', series, labels: [{ x: 1, day: '2025-01-01', label: '01.01' }], yMin: 0, yMax: 10 } })
  const config = spies.create.mock.calls[0]![1] as { data: { datasets: { spanGaps: boolean; data: { y: number | null }[] }[] }; options: { onClick: (event: { x: number }) => void } }
  expect(config.data.datasets[0]?.spanGaps).toBe(false)
  expect(config.data.datasets[0]?.data.map(p => p.y)).toEqual([7, null, 5])
  config.options.onClick({ x: 1 })
  expect(w.emitted('select')).toEqual([['2025-01-01']])
  expect(spies.create).toHaveBeenCalledTimes(1)
  expect(spies.update).not.toHaveBeenCalled()
  await w.setProps({ series: [...series], values: true })
  expect(spies.create).toHaveBeenCalledTimes(1)
  expect(spies.update).toHaveBeenCalledWith('none')
  w.unmount(); expect(spies.destroy).toHaveBeenCalledOnce()
})
it('renders the SQL sleep segments without recalculating their colour rules', () => {
  const w = mount(SleepBar, { props: { segments: [{ from: 1380, to: 1455, tone: 'red' }, { from: 1455, to: 1920, tone: 'gray' }, { from: 2090, to: 2200, tone: 'blue' }] } })
  expect(w.findAll('rect')[1]!.attributes('fill')).toBe('var(--red)')
  expect(w.findAll('rect')[2]!.attributes('fill')).toBe('var(--sleep-gray)')
  expect(w.findAll('rect')[3]!.attributes('width')).toBe('70')
  expect(w.findAll('.sleep-visual-axis span').map(t => t.text())).toEqual(['21', '23:00', '2', '5', '09:00', '12'])
  w.unmount()
})

it('updates only the visible x-axis bounds while preserving SQL line endpoints', async () => {
  const series = [{ id: 'forecast', label: 'Прогноз А', tone: 'purple' as const, points: [{ x: 1, y: 90 }, { x: 120, y: 80 }] }]
  const w = mount(LineChart, { props: { title: 'Вес А', series, labels: [{ x: 1, day: '2025-01-01', label: '01.01' }, { x: 120, day: '2025-04-30', label: '30.04' }], xMin: 1, xMax: 28 } })
  const instance = spies.create.mock.calls[0]![0] as { options: { scales: { x: { min: number; max: number } } }; data: { datasets: { data: unknown }[] } }
  expect(instance.options.scales.x).toMatchObject({ min: 1, max: 28 })
  await w.setProps({ xMin: 5, xMax: 120 })
  expect(instance.options.scales.x).toMatchObject({ min: 5, max: 120 })
  expect(instance.data.datasets[0]?.data).toEqual(series[0]!.points)
  expect(spies.create).toHaveBeenCalledOnce()
  w.unmount()
})

it('uses a separate right scale for dashed reps and Russian number formatting', async () => {
  const weighted = { id: 'weighted', label: 'Вес, кг', points: [{ x: 1, y: 12.5 }] }
  const bodyweight = { id: 'bodyweight', label: 'Повторы', axis: 'reps' as const, dashed: true, points: [{ x: 1, y: 21 }] }
  const w = mount(LineChart, { props: { title: 'Тоннаж', series: [weighted, bodyweight], labels: [{ x: 1, day: '2026-12-02', label: '02.12', tooltipTitle: '02.12.2026' }] } })
  const instance = spies.create.mock.calls[0]![0]
  expect(instance.data.datasets).toMatchObject([{ yAxisID: 'y' }, { yAxisID: 'reps', borderDash: [5, 5] }])
  expect(instance.options).toMatchObject({ locale: 'ru-RU', scales: { reps: { position: 'right', display: true } } })
  expect(instance.options.plugins.tooltip.callbacks.title([{ parsed: { x: 1 } }])).toBe('02.12.2026')
  await w.setProps({ series: [weighted] })
  expect(instance.options.scales.reps.display).toBe(false)
  w.unmount()
})

it('updates SleepBar goal labels without a reload',async()=>{
 const w=mount(SleepBar,{props:{segments:[],targetBedtime:'22:30',targetWake:'08:30'}})
 expect(w.text()).toContain('22:30');expect(w.text()).toContain('08:30')
 await w.setProps({targetBedtime:'00:30',targetWake:'10:00'})
 expect(w.text()).toContain('00:30');expect(w.text()).toContain('10:00');expect(w.text()).not.toContain('08:30')
 w.unmount()
})
it('optionally formats clock ticks and tooltips and colours individual points',()=>{
 const formatY=(n:number)=>n===1470?'00:30':'23:00'
 const w=mount(LineChart,{props:{title:'Отбой',formatY,series:[{id:'bed',label:'Отбой',points:[{x:1,y:1470}],pointColors:['#ed767d']}],labels:[{x:1,day:'2025-01-01',label:'01.01'}]}})
 const config=spies.create.mock.calls[0]![1] as {data:{datasets:{pointBackgroundColor:string[]}[]};options:{scales:{y:{ticks:{callback:(n:number)=>string}}};plugins:{tooltip:{callbacks:{label:(item:unknown)=>string}}}}}
 expect(config.options.scales.y.ticks.callback(1470)).toBe('00:30')
 expect(config.options.plugins.tooltip.callbacks.label({dataset:{label:'Отбой'},parsed:{y:1470}})).toBe('Отбой: 00:30')
 expect(config.data.datasets[0]!.pointBackgroundColor).toEqual(['#ed767d'])
 w.unmount()
})
