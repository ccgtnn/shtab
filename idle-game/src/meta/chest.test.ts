import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,migrateEnvelope,type SaveState,type FeedDay,type Claimed } from './index'
const day='1970-01-01'
const feed:FeedDay={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,sleep_streak:1,workout_done:true,workout_is_pr:true,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true}
const initial=()=>createInitialState(42,0)
function claim(state:SaveState,delta:Partial<FeedDay>={},claimed:Claimed[]=[]){
  const f={...feed,...delta}
  const r=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:f.day,feedDay:f,claimed,serverToday:f.day},0)
  if(!r.ok)throw Error(r.error)
  return r.value
}
function open(state:SaveState,heroId='lyra'){
  const r=applyCommand(state,{type:'claim-chest',heroId},0)
  if(!r.ok)throw Error(r.error)
  return r.value.state
}
it('awards all three kinds once per day, independent of ordinary claims and PR',()=>{
  const state=initial()
  const prior=['barbell','barbell-pr','sleep','bedtime','main-task'].map(k=>({key:k+':'+day}))
  const first=claim(state,{},prior)
  expect(first.state.chest).toEqual({history:[],points:7,log:{[day]:['barbell','ideal_sleep','main_task']}})
  expect(first.claims.map(c=>c.key)).toEqual(['chest-barbell:'+day,'chest-ideal-sleep:'+day,'chest-main-task:'+day])
  expect(first.reward.crystals).toBe(250)
  expect(state.chest.points).toBe(0)
  expect(claim(first.state,{},prior).state.chest.points).toBe(7)
  expect(claim(initial(),{},first.claims).state.chest.points).toBe(0)
  expect(claim(first.state,{day:'1970-01-02'}).state.chest.points).toBe(14)
  expect(claim(initial(),{bed_before_target:false}).state.chest.points).toBe(3)
})
it('keeps overflow, grants new SSR and duplicates, refuses max-star choices',()=>{
  const state=initial();state.chest.points=125
  const first=open(state)
  expect(first.chest.points).toBe(65);expect(first.heroes.lyra?.stars).toBe(1)
  const second=open(first)
  expect(second.chest.points).toBe(5);expect(second.heroes.lyra?.stars).toBe(2)
  expect(state.chest.points).toBe(125)
  second.chest.points=60;second.heroes.lyra!.stars=5
  expect(applyCommand(second,{type:'claim-chest',heroId:'lyra'},0)).toEqual({ok:false,error:'INVALID_COMMAND'})
  expect(second.chest.points).toBe(60);expect(second.shards).toBe(0)
  expect(second.summonRng).toBe(state.summonRng)
  expect(second.summonPity).toBe(state.summonPity)
})
it('rejects low points and non-SSR or unknown IDs',()=>{
  const state=initial();state.chest.points=59
  expect(applyCommand(state,{type:'claim-chest',heroId:'lyra'},0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  state.chest.points=60
  for(const heroId of ['mia','seira','missing'])expect(applyCommand(state,{type:'claim-chest',heroId},0)).toEqual({ok:false,error:'INVALID_COMMAND'})
})
it('pays only the long reward on six-day multiples and never repeats a day',()=>{
  const baseline=claim(initial(),{sleep_streak:1})
  for(const [streak,bonus] of [[0,0],[3,1000],[6,3000],[7,0],[9,1000],[12,3000]] as const){
    const first=claim(initial(),{sleep_streak:streak})
    expect(first.reward.crystals-baseline.reward.crystals).toBeCloseTo(bonus)
    expect(first.claims.some(c=>c.key==='sleep-streak:'+day)).toBe(bonus>0)
    expect(claim(first.state,{sleep_streak:streak}).reward.crystals).toBe(0)
    expect(claim(initial(),{sleep_streak:streak},first.claims).reward.crystals).toBe(0)
  }
  expect(economyConfig.barbell.crystals).toBe(1000)
  expect(economyConfig.barbell.prCrystals).toBe(500)
})
it('migrates v9 through v10 to v11 and initializes chest without losing state',()=>{
  const state=initial(),{chest,...old}=state
  const result=migrateEnvelope({schemaVersion:9,savedAtMs:0,data:{...old,schemaVersion:9}})
  expect(result).toEqual({ok:true,value:{schemaVersion:22,savedAtMs:0,data:{...state,chest}}})
})

it('records openings atomically and retains exactly 90 source days on writes',()=>{
 const state=initial()
 state.chest.points=120
 state.chest.history=[{kind:'open',day:'2026-09-08',heroId:'nox',points:60},{kind:'open',day:'2026-09-09',heroId:'airi',points:60}]
 state.chest.log={'2026-09-08':['barbell'],'2026-09-09':['main_task']}
 const now=1796623200000
 const result=applyCommand(state,{type:'claim-chest',heroId:'lyra'},now)
 if(!result.ok)throw Error(result.error)
 expect(result.value.state.chest.history).toEqual([{kind:'open',day:'2026-09-09',heroId:'airi',points:60},{kind:'open',day:'2026-12-07',heroId:'lyra',points:60}])
 expect(result.value.state.chest.log).toEqual({'2026-09-09':['main_task']})
 expect(state.chest.history).toHaveLength(2)
 expect(result.value.state.chest.points).toBe(60)
})

it('adds empty opening history when migrating v14',()=>{
 const current=initial()
 const old={...current,schemaVersion:14,chest:{points:17,log:{[day]:['barbell']}}}
 const result=migrateEnvelope({schemaVersion:14,savedAtMs:0,data:old})
 expect(result).toEqual({ok:true,value:{schemaVersion:22,savedAtMs:0,data:{...old,schemaVersion:22,safe:createInitialState(old.sessionSeed,0).safe,factionChest:createInitialState(old.sessionSeed,0).factionChest,towerConsolationsToday:0,bonusBoards:{},chest:{...old.chest,history:[]}}}})
})

it('adds 250 crystals to yesterday’s eligible night once, independent of streak and season',()=>{
  const day='2026-12-20',serverToday='2026-12-21'
  const feedDay={...feed,day,workout_done:false,workout_is_pr:false,main_task_done:false}
  for(const sleep_streak of [1,3,6]){
    const prior=['sleep','bedtime'].map(key=>({key:key+':'+day}))
    const cmd={type:'CLAIM_SHTAB_DAY' as const,day,serverToday,feedDay:{...feedDay,sleep_streak},claimed:prior}
    const result=applyCommand(initial(),cmd,0)
    if(!result.ok)throw Error(result.error)
    const streak=sleep_streak===3?1000:sleep_streak===6?3000:0
    expect(result.value.reward.crystals).toBe(250+streak)
    expect(result.value.claims.map(c=>c.key)).toEqual([...(streak?['sleep-streak:'+day]:[]),'chest-ideal-sleep:'+day])
    expect(result.value.state.chest.points).toBe(4)
    expect(applyCommand(result.value.state,cmd,0)).toMatchObject({ok:true,value:{reward:{crystals:0},claims:[]}})
    expect(applyCommand(initial(),{...cmd,claimed:[...prior,...result.value.claims]},0)).toMatchObject({ok:true,value:{reward:{crystals:0},claims:[]}})
  }
})

it('requires recorded sleep and target bedtime, and skips already received chest claims',()=>{
  const prior=['barbell','barbell-pr','sleep','bedtime','main-task'].map(k=>({key:k+':'+day}))
  expect(claim(initial(),{sleep_logged:false},prior).reward.crystals).toBe(0)
  expect(claim(initial(),{bed_before_target:false},prior).reward.crystals).toBe(0)
  expect(claim(initial(),{},[...prior,{key:'chest-ideal-sleep:'+day}]).reward.crystals).toBe(0)
  const state=initial()
  state.chest.log[day]=['ideal_sleep']
  expect(claim(state,{},prior).reward.crystals).toBe(0)
})

it('requires explicit wake success; old feeds and late wake keep ordinary sleep and bedtime rewards',()=>{
 const prior=[{key:'sleep:'+day},{key:'bedtime:'+day},{key:'barbell:'+day},{key:'barbell-pr:'+day},{key:'main-task:'+day},{key:'chest-barbell:'+day},{key:'chest-main-task:'+day}]
 for(const wake_before_target of [undefined,false]){
  const result=claim(initial(),{wake_before_target,sleep_streak:6},prior)
  expect(result.reward.crystals).toBe(0)
  expect(result.claims.some(c=>c.key.startsWith('sleep-streak:')||c.key.startsWith('chest-ideal-sleep:'))).toBe(false)
 }
})
