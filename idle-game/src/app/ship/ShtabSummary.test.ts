import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,type FeedDay } from '../../meta'
import { activityStatus,availableClaims,dayClaimed } from './shtab-summary'
import ShtabSummary from './ShtabSummary.vue'
import RewardsInfo from './RewardsInfo.vue'
const yesterday:FeedDay={day:'2026-12-06',sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:true,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
const today={...yesterday,day:'2026-12-07',workout_done:false}
it('renders columns compactly, marks claims and labels every status',()=>{
 const state=createInitialState(1,0)
 const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:yesterday.day,feedDay:yesterday,serverToday:today.day,claimed:[]},0)
 if(!result.ok)throw Error(result.error)
 const feed={today,yesterday,server_now_ms:0}
 const w=mount(ShtabSummary,{props:{feed,state:result.value.state}})
 expect(w.findAll('thead th').map(h=>h.text())).toEqual(['Дела','ВчераЗабрано','Сегодня'])
 expect(w.findAll('tbody tr')).toHaveLength(8)
 expect(w.get('[aria-label="Отбой, вчера: Сделано"] .activity-dot').classes()).toContain('green')
 expect(w.get('[aria-label="Дело дня, вчера: Упущено"] .activity-dot').classes()).toContain('red')
 expect(w.get('[aria-label="Штанга, сегодня: Не отмечено"] .activity-dot').classes()).toContain('gray')
 expect(availableClaims(result.value.state,feed)).toBe(true)
 w.unmount()
})
it('distinguishes a missed bedtime from today’s still available activities',()=>{
 const missing={...today,sleep_logged:false,bed_before_target:false,habits_done:0,habits_total:1}
 expect(activityStatus(missing,true,'wake').color).toBe('gray')
 expect(activityStatus(missing,false,'wake').color).toBe('red')
 expect(activityStatus({...missing,sleep_logged:true},true,'bedtime').color).toBe('red')
 expect(activityStatus({...missing,habits_done:1},true,'habits').color).toBe('green')
 expect(activityStatus(missing,false,'workout').color).toBe('gray')
})
it('opens reward amounts from the economy config',async()=>{
 const w=mount(ShtabSummary,{props:{feed:null,state:null},global:{stubs:{teleport:true}}})
 await w.get('button[aria-label="За что награды"]').trigger('click')
 const info=w.getComponent(RewardsInfo)
 expect(info.text()).toContain('Идеальный сон')
 expect(info.text()).toContain(economyConfig.idealSleep.crystals+' 💎')
 expect(info.text()).toContain(economyConfig.sleepStreak.short.crystals.toLocaleString('ru-RU').replace(/\u00a0/g,' '))
 expect(info.text()).toContain('Отбой — время, когда ты лёг спать')
 w.unmount()
})

it('does not label an empty day as already claimed',()=>{
 const empty={...today,sleep_logged:false,bed_before_target:false}
 expect(dayClaimed(createInitialState(1,0),{today:empty,yesterday,server_now_ms:0},empty)).toBe(false)
})

it('shows separate bedtime and wake outcomes for today and yesterday',()=>{
 for(const row of ['bedtime','wake'] as const){
  expect(activityStatus({...today,sleep_logged:false},true,row).color).toBe('gray')
  expect(activityStatus({...today,sleep_logged:false},false,row).color).toBe('red')
 }
 expect(activityStatus({...today,wake_before_target:false},true,'wake').color).toBe('red')
 expect(activityStatus({...today,wake_before_target:undefined},true,'wake').color).toBe('red')
 expect(activityStatus(today,true,'wake').color).toBe('green')
})

it('offers nothing and does not show claimed for a recorded sleep with both red targets',()=>{
 const red={...today,sleep_logged:true,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false}
 const feed={today:red,yesterday:{...red,day:yesterday.day},server_now_ms:0},state=createInitialState(42,0)
 expect(availableClaims(state,feed)).toBe(false)
 expect(dayClaimed(state,feed,red)).toBe(false)
 const w=mount(ShtabSummary,{props:{state,feed}})
 expect(w.text()).not.toContain('Забрано')
 expect(w.get('[aria-label="Подъём, сегодня: Упущено"] .activity-dot').classes()).toContain('red')
 expect(w.get('[aria-label="Отбой, сегодня: Упущено"] .activity-dot').classes()).toContain('red')
 w.unmount()
})
it('shows one weekly progress line and hides it for a legacy feed',async()=>{
 const state=createInitialState(1,0),feed={today:{...today,sleep_week:2},yesterday,server_now_ms:0}
 const w=mount(ShtabSummary,{props:{state,feed}})
 try{
  expect(w.get('.sleep-week-summary').text()).toBe('Сон на неделе: 2 из 7 · до бонуса 1')
  await w.setProps({feed:{...feed,today:{...today,sleep_week:7}}});expect(w.get('.sleep-week-summary').text()).toBe('Сон на неделе: 7 из 7')
  await w.setProps({feed:{...feed,today}});expect(w.find('.sleep-week-summary').exists()).toBe(false)
 }finally{w.unmount()}
})
it('declines all weekly thresholds in the rewards help',()=>{
 const w=mount(RewardsInfo,{global:{stubs:{Teleport:true}}})
 try{for(const phrase of ['3 ночи','5 ночей','7 ночей'])expect(w.text()).toContain(phrase)}finally{w.unmount()}
})
it('shows repetition counts as optional and removes claimed when a top-up appears',()=>{
 const state=createInitialState(1,0)
 state.localClaims['pushups:'+today.day]=20/200
 const feed={server_now_ms:0,today:{...today,sleep_logged:false,bed_before_target:false,habits_total:0,habits_done:0,habits_points_total:0,habits_points_done:0,pushups:20,squats:0},yesterday:{...yesterday,pushups:15,squats:0}}
 const w=mount(ShtabSummary,{props:{state,feed}})
 expect(w.get('[aria-label="Отжимания, сегодня: Записано"]').text()).toBe('20')
 expect(w.get('[aria-label="Приседания, вчера: Не отмечено"] .activity-dot').classes()).toContain('gray')
 expect(dayClaimed(state,feed,feed.today)).toBe(true)
 expect(dayClaimed(state,feed,{...feed.today,pushups:35})).toBe(false)
 w.unmount()
})
it('opens reward history from the icon next to reward help',async()=>{
 const w=mount(ShtabSummary,{props:{state:createInitialState(1,0),feed:{server_now_ms:0,today,yesterday}}})
 await w.get('[aria-label="История наград"]').trigger('click')
 expect(w.emitted('history')).toHaveLength(1)
 expect(w.find('[aria-label="За что награды"]').exists()).toBe(true)
 w.unmount()
})
