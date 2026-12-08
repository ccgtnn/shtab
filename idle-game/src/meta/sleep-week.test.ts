import { expect,it } from 'vitest'
import { dayOrdinal,dayFromOrdinal } from '../core'
import { applyCommand,createInitialState,economyConfig,sleepWeekStart,type FeedDay,type SaveState,type Claimed } from './index'
const night=(day:string,count?:number):FeedDay=>({day,sleep_week:count,sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0})
function claim(state:SaveState,feedDay:FeedDay,claimed:Claimed[]=[]){const r=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:feedDay.day,serverToday:feedDay.day,feedDay,claimed},0);if(!r.ok)throw Error(r.error);return r.value}
const weekly=(claims:{key:string}[])=>claims.filter(c=>c.key.startsWith('sleep-week-')).map(c=>c.key.split(':')[0])
it('awards cumulative 3/5/7 thresholds once, without requiring consecutive nights',()=>{
 let state=createInitialState(42,0),count=0
 for(const [day,ideal] of [['2026-12-07',true],['2026-12-08',false],['2026-12-09',true],['2026-12-10',false],['2026-12-11',true],['2026-12-12',true],['2026-12-13',true]] as const){
  if(!ideal)continue
  const out=claim(state,night(day,++count))
  expect(weekly(out.claims)).toEqual(count===3?['sleep-week-3']:count===5?['sleep-week-5']:[])
  expect(weekly(claim(out.state,night(day,count)).claims)).toEqual([])
  state=out.state
 }
 // Another full calendar week reaches all three; each bonus is additional.
 state=createInitialState(42,0)
 for(let n=1;n<=7;n++){
  const day=dayFromOrdinal(dayOrdinal('2026-12-07')+n-1),out=claim(state,night(day,n))
  expect(weekly(out.claims)).toEqual([3,5,7].includes(n)?['sleep-week-'+n]:[])
  state=out.state
 }
})
it('pays two newly reached thresholds at once after late entry, checks local and server claims over the whole week',()=>{
 const day='2026-12-12',baseline=claim(createInitialState(1,0),night(day)).reward.crystals
 const first=claim(createInitialState(1,0),night(day,5))
 expect(first.reward.crystals-baseline).toBe(3000);expect(weekly(first.claims)).toEqual(['sleep-week-3','sleep-week-5'])
 for(const server of [false,true]){
  const state=createInitialState(1,0),paid={key:'sleep-week-3:2026-12-09'}
  if(!server)state.localClaims[paid.key]=1
  const next=claim(state,night('2026-12-13',7),server?[paid]:[])
  expect(weekly(next.claims)).toEqual(['sleep-week-5','sleep-week-7'])
 }
 expect(weekly(claim(first.state,night('2026-12-13',5)).claims)).toEqual([])
})
it('resets on Monday including a week spanning New Year, and never pays without an ideal night or sleep_week',()=>{
 expect(sleepWeekStart('2027-01-03')).toBe('2026-12-28');expect(sleepWeekStart('2027-01-04')).toBe('2027-01-04')
 const state=createInitialState(1,0);state.localClaims['sleep-week-3:2026-12-30']=1
 expect(weekly(claim(state,night('2027-01-03',3)).claims)).toEqual([])
 expect(weekly(claim(state,night('2027-01-06',3)).claims)).toEqual(['sleep-week-3'])
 for(const change of [{sleep_week:undefined},{sleep_logged:false},{bed_before_target:false},{wake_before_target:false}])expect(weekly(claim(createInitialState(1,0),{...night('2026-12-13',7),...change}).claims)).toEqual([])
})
it('keeps base barbell and main task at 400, paid once while retaining the existing barbell multiplier',()=>{
 expect(economyConfig.barbell.crystals).toBe(400);expect(economyConfig.mainTask.crystals).toBe(400)
 for(const kind of ['workout_done','main_task_done'] as const){
  const f={...night('2026-12-08'),sleep_logged:false,[kind]:true},out=claim(createInitialState(1,0),f)
  expect(out.reward.crystals).toBe(kind==='workout_done'?400*(1+economyConfig.barbell.streakRate):400)
  expect(claim(out.state,f).reward.crystals).toBe(0)
  expect(claim(createInitialState(1,0),f,out.claims).reward.crystals).toBe(0)
 }
})
