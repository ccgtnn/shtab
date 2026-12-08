import type { OverviewDay } from '@/api'
import { clock,clockMinutes,nightBedMinute,nightWakeMinute,type PlotSeries,type SliderRange } from '@/shared'
export type SleepChartKind='bed'|'wake'
export const sleepDayX=(date:string)=>Date.parse(date+'T00:00:00Z')/86400000
export const sleepDate=(x:number)=>new Date(x*86400000).toISOString().slice(0,10)
export function sleepPlot(days:OverviewDay[],kind:SleepChartKind,goal:string,range:SliderRange){
 const minute=kind==='bed'?nightBedMinute:nightWakeMinute
 const target=minute(goal)
 const points=days.map(day=>({x:sleepDayX(day.date),y:day[kind==='bed'?'bedLocal':'wakeLocal']==null?null:minute(day[kind==='bed'?'bedLocal':'wakeLocal']!)}))
 const visible=points.filter(p=>p.y!==null&&p.x>=range[0]&&p.x<=range[1])
 const values=visible.map(p=>p.y!)
 const mean=values.length?values.reduce((a,b)=>a+b,0)/values.length:null
 const series:PlotSeries[]=[{id:'sleep',label:kind==='bed'?'Отбой':'Подъём',tone:'blue',points,pointRadius:4,pointColors:points.map(p=>p.y==null?'transparent':p.y<=target?'#66cc99':'#ed767d')},
  {id:'goal',label:'Цель '+clock(clockMinutes(goal)),color:'#9ca9b8',points:[{x:range[0],y:target},{x:range[1],y:target}],pointRadius:0,dashed:true}]
 return {series,mean,onTime:values.filter(v=>v<=target).length,count:values.length,target}
}
