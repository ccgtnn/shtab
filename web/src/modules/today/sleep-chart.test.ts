import { expect,it } from 'vitest'
import type { OverviewDay } from '@/api'
import { sleepDayX,sleepPlot } from './sleep-chart'
const day=(date:string,bedLocal:string|null,wakeLocal:string|null):OverviewDay=>({date,bedLocal,wakeLocal,mood:null,energy:null,wellbeing:null,efficiency:null,hasNotes:false,sleepMinutes:null,sleepScore:null,rings:{tasks:null,sleep:null,pills:null,trackers:null},actionsGood:null,actionsBad:null})
it('plots 00:30 after 23:00, preserves gaps, counts seconds and averages only the selected window',()=>{
 const days=[day('2025-02-01','23:00:00','09:00:00'),day('2025-02-02',null,null),day('2025-02-03','00:30:00','09:00:01')]
 const p=sleepPlot(days,'bed','23:00',[sleepDayX('2025-02-01'),sleepDayX('2025-02-03')])
 expect(p.series[0]!.points.map(p=>p.y)).toEqual([1380,null,1470])
 expect(p.series[0]!.pointColors).toEqual(['#66cc99','transparent','#ed767d'])
 expect(p.mean).toBe(1425);expect(p.onTime).toBe(1);expect(p.count).toBe(2)
 const subset=sleepPlot(days,'bed','23:00',[sleepDayX('2025-02-02'),sleepDayX('2025-02-03')])
 expect(subset.mean).toBe(1470);expect(subset.onTime).toBe(0)
 const wake=sleepPlot(days,'wake','09:00',[sleepDayX('2025-02-01'),sleepDayX('2025-02-03')])
 expect(wake.onTime).toBe(1)
})
