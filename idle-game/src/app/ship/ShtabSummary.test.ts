import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,type FeedDay } from '../../meta'
import { activityStatus,availableClaims,dayClaimed } from './shtab-summary'
import ShtabSummary from './ShtabSummary.vue'
import RewardsInfo from './RewardsInfo.vue'
const today:FeedDay={day:'2026-12-09',sleep_logged:false,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
it.each([false,true])('shows all four activity states for today=%s',(isToday)=>{
 expect(activityStatus({...today,task_weight_done:3},isToday,'tasks',false).color).toBe('yellow')
 expect(activityStatus({...today,task_weight_done:3},isToday,'tasks',true).color).toBe('green')
 expect(activityStatus({...today,task_weight_done:0},isToday,'tasks',false).color).toBe('red')
 expect(activityStatus(today,isToday,'tasks',false).color).toBe('gray')
 for(const row of ['bedtime','wake','workout','record','task'] as const)expect(activityStatus(today,isToday,row).color).toBe('red')
 expect(activityStatus(today,isToday,'habits').color).toBe('gray')
 expect(activityStatus(today,isToday,'pushups').color).toBe('gray')
 expect(activityStatus({...today,pushups:0},isToday,'pushups').color).toBe('red')
 expect(activityStatus({...today,wake_before_target:undefined},isToday,'wake').color).toBe('gray')
 expect(activityStatus(null,isToday,'task').color).toBe('gray')
 expect(activityStatus(today,isToday,'task',false,'2026-12-08').color).toBe('gray')
})
it.each(['yellow','green','red','gray'] as const)('renders task weights and %s dots in both columns',color=>{
 const weight=color==='gray'?undefined:color==='red'?0:3
 const feed={server_now_ms:0,today:{...today,task_weight_done:weight},yesterday:{...today,day:'2026-12-08',task_weight_done:weight}}
 let state=createInitialState(42,0)
 if(color==='green')for(const day of [feed.today,feed.yesterday]){
  const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:today.day,claimed:[]},0)
  if(!result.ok)throw Error(result.error)
  state=result.value.state
 }
 const w=mount(ShtabSummary,{props:{state,feed}})
 try{
  expect(w.findAll('tbody tr')).toHaveLength(9)
  const label={yellow:'ждёт получения',green:'Сделано',red:'Не выполнено',gray:'Нет данных'}[color]
  for(const column of ['вчера','сегодня']){
   const cell=w.get(`[aria-label="Дела, ${column}: ${label}"]`)
   expect(cell.text()).toBe(`${weight??0}/12`);expect(cell.get('.activity-dot').classes()).toContain(color)
  }
 }finally{w.unmount()}
})
it('resets claimed when additional weight is recorded and caps the displayed daily progress',async()=>{
 let state=createInitialState(42,0)
 const day={...today,task_weight_done:3},feed={server_now_ms:0,today:day,yesterday:{...today,day:'2026-12-08'}}
 const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:day.day,claimed:[]},0)
 if(!result.ok)throw Error(result.error)
 state=result.value.state
 expect(dayClaimed(state,feed,day)).toBe(true)
 expect(dayClaimed(state,feed,{...day,task_weight_done:4})).toBe(false)
 expect(availableClaims(state,{...feed,today:{...day,task_weight_done:4}})).toBe(true)
 const w=mount(ShtabSummary,{props:{state,feed:{...feed,today:{...day,task_weight_done:20}}}})
 expect(w.get('[aria-label="Дела, сегодня: ждёт получения"]').text()).toBe('12/12')
 w.unmount()
})
it('opens history and explains rewards and all dot colors',async()=>{
 const w=mount(ShtabSummary,{props:{state:null,feed:null},global:{stubs:{Teleport:true}}})
 await w.get('[aria-label="История наград"]').trigger('click');expect(w.emitted('history')).toHaveLength(1)
 await w.get('[aria-label="За что награды"]').trigger('click')
 const info=w.getComponent(RewardsInfo)
 expect(info.text()).toContain('50 за единицу веса, до 600 в день')
 expect(info.text()).toContain(String(economyConfig.idealSleep.crystals))
 expect(info.text()).toContain('Жёлтая точка — ждёт получения')
 for(const phrase of ['3 ночи','5 ночей','7 ночей'])expect(info.text()).toContain(phrase)
 w.unmount()
})
it('shows weekly progress and hides it for legacy feed; empty days are never claimed',async()=>{
 const state=createInitialState(42,0),feed={server_now_ms:0,today:{...today,sleep_week:2},yesterday:{...today,day:'2026-12-08'}}
 const w=mount(ShtabSummary,{props:{state,feed}})
 expect(w.get('.sleep-week-summary').text()).toBe('Сон на неделе: 2 из 7 · до бонуса 1')
 await w.setProps({feed:{...feed,today}});expect(w.find('.sleep-week-summary').exists()).toBe(false)
 expect(dayClaimed(state,feed,today)).toBe(false);expect(w.text()).not.toContain('Забрано')
 w.unmount()
})
