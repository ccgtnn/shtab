import { mount,flushPromises } from '@vue/test-utils'
import { beforeEach,expect,it,vi } from 'vitest'
import { loadSleepHistory,type OverviewDay } from '@/api'
import { sleepRevision } from '@/shared'
import SleepCharts from './SleepCharts.vue'
import { sleepDayX } from '../sleep-chart'
vi.mock('@/api',()=>({loadSleepHistory:vi.fn()}))
const row=(date:string,bedLocal:string|null)=>({date,bedLocal,wakeLocal:bedLocal?'09:00:00':null} as OverviewDay)
const props={open:false,kind:'bed' as const,today:'2025-02-04',bedtime:'23:00',wake:'09:00'}
const stubs={Sheet:{props:['open'],template:'<section><slot /></section>'},LineChart:true,RangeSlider:true}
beforeEach(()=>vi.mocked(loadSleepHistory).mockResolvedValue([row('2025-02-01','23:00:00'),row('2025-02-02',null),row('2025-02-03','00:30:00'),row('2025-02-04',null)]))
it('loads lazily, opens the whole period each time, caches while closed and refreshes after sleep changes',async()=>{
 const w=mount(SleepCharts,{props,global:{stubs}})
 expect(loadSleepHistory).not.toHaveBeenCalled()
 await w.setProps({open:true});await flushPromises()
 const range=w.getComponent({name:'RangeSlider'})
 expect(range.props('modelValue')).toEqual([sleepDayX('2025-02-01'),sleepDayX('2025-02-04')])
 range.vm.$emit('update:modelValue',[sleepDayX('2025-02-03'),sleepDayX('2025-02-04')]);await flushPromises()
 expect(w.text()).toContain('Среднее за период 00:30 · вовремя 0 из 1')
 await w.setProps({open:false});await w.setProps({open:true})
 expect(w.getComponent({name:'RangeSlider'}).props('modelValue')).toEqual([sleepDayX('2025-02-01'),sleepDayX('2025-02-04')])
 expect(loadSleepHistory).toHaveBeenCalledOnce()
 sleepRevision.value++;await flushPromises();expect(loadSleepHistory).toHaveBeenCalledTimes(2)
 await w.setProps({bedtime:'01:00'});expect(w.text()).toContain('Цель 01:00')
 w.getComponent({name:'LineChart'}).vm.$emit('select','2025-02-03');await flushPromises()
 expect(w.text()).toContain('03.02.2025 · 00:30')
 w.unmount()
})
it('shows loading, retryable error and no data',async()=>{
 vi.mocked(loadSleepHistory).mockRejectedValueOnce(Error('offline'))
 const w=mount(SleepCharts,{props:{...props,open:true},global:{stubs}})
 expect(w.text()).toContain('Загружаю');await flushPromises();expect(w.text()).toContain('Не удалось')
 vi.mocked(loadSleepHistory).mockResolvedValueOnce([])
 await w.get('button').trigger('click');await flushPromises();expect(w.text()).toContain('Пока нет данных')
 w.unmount()
})
