import {expect,it} from 'vitest'
import {DAY_MS} from '../core'
import {applyCommand,createInitialState,trainingAttempt,zeroAmounts,type Command,type SaveState} from './index'
const today='1970-01-10',yesterday='1970-01-09',now=9*DAY_MS
function run(state:SaveState,cmd:Command,day=today){
  const result=applyCommand(state,cmd,now,undefined,day)
  if(!result.ok)throw Error(result.error)
  return result.value
}
it('prunes entries older than seven logical days, keeps age seven and future, without mutating input',()=>{
  const state=createInitialState(42,now)
  for(const day of ['1970-01-01','1970-01-02','1970-01-03',yesterday,today,'1970-01-11']){
    state.localClaims['sleep:'+day]=1
    state.zoneCounts[day+':morning']=2
  }
  const result=run(state,{type:'COLLECT_AFK'}).state
  expect(Object.keys(result.localClaims)).toEqual(['1970-01-03',yesterday,today,'1970-01-11'].map(d=>'sleep:'+d))
  expect(Object.keys(result.zoneCounts)).toEqual(['1970-01-03',yesterday,today,'1970-01-11'].map(d=>d+':morning'))
  expect(Object.keys(state.localClaims)).toHaveLength(6)
  expect(Object.keys(state.zoneCounts)).toHaveLength(6)
})
it('retains today/yesterday claims, including training attempts, and never pays duplicate Shtab rewards',()=>{
  const s=createInitialState(42,now)
  for(const day of [today,yesterday]){
    s.localClaims['main-task:'+day]=1
    s.localClaims['chest-main-task:'+day]=1
    s.localClaims['training-morning:'+day]=1
    s.localClaims['training-morning-2:'+day]=1
    s.zoneCounts[day+':morning']=2
  }
  s.localClaims['main-task:1970-01-01']=1
  let state=run(s,{type:'COLLECT_AFK'}).state
  for(const day of [today,yesterday]){
    const result=run(state,{type:'CLAIM_SHTAB_DAY',day,serverToday:today,claimed:[],feedDay:{day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true}})
    expect(result.reward).toEqual(zeroAmounts());expect(result.claims).toEqual([])
    expect(trainingAttempt(result.state,day,'morning')).toBe(3)
    state=result.state
  }
  expect(state.localClaims['main-task:1970-01-01']).toBeUndefined()
  expect(state.balances).toEqual(s.balances)
  expect(state.chest.points).toBe(0)
})
it('uses supplied corrected day rather than raw clock date',()=>{
  const s=createInitialState(42,now)
  s.localClaims['sleep:1970-01-03']=1;s.zoneCounts['1970-01-03:morning']=1
  const result=run(s,{type:'COLLECT_AFK'},'1970-01-11')
  expect(result.state.localClaims).toEqual({});expect(result.state.zoneCounts).toEqual({})
})

it('finishing a training no longer prunes zone counts aged two through seven days',()=>{
  let s=createInitialState(42,now)
  for(const day of ['1970-01-02','1970-01-03','1970-01-08'])s.zoneCounts[day+':morning']=1
  s=run(s,{type:'START_TRAINING',id:'a',day:today,attempt:1,correctedNowMs:now+3*3600000}).state
  for(let index=0;index<s.training!.games.length;index++){
    const game=s.training!.games[index]!
    s=run(s,{type:'TRAINING_ROUND',id:'a',index,game,serverToday:today,round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:false}}).state
  }
  expect(s.zoneCounts).toEqual({'1970-01-03:morning':1,'1970-01-08:morning':1,[today+':morning']:1})
})
