import { expect, it } from 'vitest'
import { DAY_MS } from '../core'
import { applyCommand, createInitialState, economyConfig as config, migrateEnvelope, CURRENT_SCHEMA, upgradeCost, type Command, type SaveState, type FeedDay } from './index'
import { drawSlot, creditReward, bagReward, allReward } from './economy/rewards'
import { currenciesA, hourlyRate, zeroAmounts, type Amounts } from './economy/config'
const now = 0, day = '1970-01-01'
const initial = () => createInitialState(42, now)
const feed: FeedDay = { day, sleep_logged: true, bed_before_target: true, wake_before_target: true, workout_done: true, workout_is_pr: true, habits_done: 1, habits_total: 3, habits_points_done:2, habits_points_total:6, main_task_done: true }
function run(s: SaveState, cmd: Command, ms = now) {
  const result = applyCommand(s, cmd, ms, config)
  if (!result.ok) throw new Error(result.error)
  return result.value
}
it('bag has exactly 5/4/3 slots and touches only bag RNG', () => {
  const s = initial(), rng = { ...s.rng }
  const slots = Array.from({ length: 12 }, () => drawSlot(s, config))
  expect(slots.filter(x => x === 'credits')).toHaveLength(5)
  expect(slots.filter(x => x === 'heroXp')).toHaveLength(4)
  expect(slots.filter(x => x === 'essence')).toHaveLength(3)
  expect(s.bag).toEqual([])
  expect(s.rng).toEqual({ ...rng, bag: s.rng.bag })
  expect(s.rng.bag).not.toBe(rng.bag)
})
it('bag and direct rewards have equal total currency-hours for the same N', () => {
  const s = initial()
  const hours = (r: Amounts) => currenciesA.reduce((sum, c) => sum + r[c] / hourlyRate(c, s.maxReachedChapter, config), 0)
  for (const n of [1, 5, 14, 5 / 3]) {
    for (const slots of [1, 3, 12, 13]) {
      const direct = allReward(s, n, config)
      const bag = bagReward(s, n, slots, config)
      expect(hours(bag)).toBeCloseTo(hours(direct), 10)
      expect(hours(bag)).toBeCloseTo(n * currenciesA.length, 10)
    }
  }
})
it('accumulates fractions for all four currencies', () => {
  const s = initial()
  for (let i = 0; i < 10; i++) creditReward(s, { credits: .1, heroXp: .1, essence: .1, crystals: .1 })
  expect(s.balances).toEqual({ credits: 1, heroXp: 1, essence: 1, crystals: 1 })
  expect(s.pendingFractions).toEqual(zeroAmounts())
})
it('floors habits ratio and pays top-up once using the same currency and multiplier', () => {
  const first = run(initial(), { type: 'CLAIM_SHTAB_DAY', day, feedDay: feed, claimed: [], serverToday: day })
  expect(first.claims.find(c => c.key.startsWith('habits:'))?.ratio).toBe(.3333)
  const next = run(first.state, { type: 'CLAIM_SHTAB_DAY', day, feedDay: { ...feed, habits_done: 2, habits_points_done:4 }, claimed: first.claims, serverToday: day })
  expect(next.claims).toEqual([{key:'habits:'+day,day,ratio:.6666}])
  expect(next.state.rng.bag).toBe(first.state.rng.bag)
  expect(next.state.habitSlots).toEqual(first.state.habitSlots)
  const slot = first.state.habitSlots[day]!
  expect(next.reward[slot] / hourlyRate(slot, first.state.maxReachedChapter, config)).toBeCloseTo(5 * .3333 * 1.02)
  expect(next.reward.crystals).toBeCloseTo(10 * .3333 * 1.02)
  const repeat = run(next.state, { type:'CLAIM_SHTAB_DAY',day,feedDay:{...feed,habits_done:2,habits_points_done:4},claimed:[],serverToday:day })
  expect(repeat.claims).toEqual([])
  expect(repeat.reward).toEqual(zeroAmounts())
})
it('zero scheduled habits splits the budget between sleep and bedtime, no habits claim', () => {
  const f = {...feed, workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
  const a = run(initial(),{type:'CLAIM_SHTAB_DAY',day,feedDay:f,claimed:[],serverToday:day})
  expect(a.claims.map(c=>c.key)).toEqual(['sleep:'+day,'bedtime:'+day,'chest-ideal-sleep:'+day])
  expect(a.reward.crystals).toBeCloseTo(30*1.02+250)
})
it('server day validation ignores local fallback; rejects older day without mutation', () => {
  const s=initial()
  expect(applyCommand(s,{type:'CLAIM_SHTAB_DAY',day,feedDay:feed,claimed:[],serverToday:'1970-01-03'},now)).toEqual({ok:false,error:'INVALID_DAY'})
  expect(run(s,{type:'CLAIM_SHTAB_DAY',day,feedDay:feed,claimed:[],serverToday:'1970-01-02'}).claims.length).toBeGreaterThan(0)
  expect(s).toEqual(initial())
})
it('AFK caps by storage and settles at old rate before engines/storage upgrade', () => {
  const s=initial(); s.balances.credits=100000
  const a=run(s,{type:'UPGRADE_COMPARTMENT',id:'engines'},DAY_MS/2)
  expect(a.state.afkBank).toBe(4)
  const b=run(a.state,{type:'UPGRADE_COMPARTMENT',id:'storage'},DAY_MS)
  expect(b.state.afkBank).toBeCloseTo(4 + 2/34)
  const collected=run(b.state,{type:'COLLECT_AFK'},DAY_MS)
  expect(collected.reward.credits).toBeCloseTo((4+2/34)*120)
  expect(collected.state.afkBank).toBe(0)
  expect(run(initial(),{type:'COLLECT_AFK'},DAY_MS*3).reward.credits).toBe(480)
})
it('clock rollback skips interval and never double counts, errors leave input unchanged', () => {
  const s=initial(), a=run(s,{type:'COLLECT_AFK'},DAY_MS)
  const b=run(a.state,{type:'COLLECT_AFK'},DAY_MS-120000)
  expect(b.reward).toEqual(zeroAmounts()); expect(b.state.clockRollback).toBe(true)
  expect(run(b.state,{type:'COLLECT_AFK'},DAY_MS).reward).toEqual(zeroAmounts())
  expect(applyCommand(s,{type:'UPGRADE_COMPARTMENT',id:'engines'},DAY_MS)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  expect(s).toEqual(initial())
})
it('upgrade price is integer and essence due entering level 5; cap 35', () => {
  const s=initial()
  expect(upgradeCost(s,'bridge',config)).toEqual({credits:400,essence:0})
  s.compartments.bridge=4
  expect(upgradeCost(s,'bridge',config)?.essence).toBe(80)
  s.compartments.bridge=35
  expect(applyCommand(s,{type:'UPGRADE_COMPARTMENT',id:'bridge'},now)).toEqual({ok:false,error:'MAX_LEVEL'})
})
it('chains synthetic migrations and rejects future or missing versions', () => {
  const envelope={schemaVersion:1,savedAtMs:0,data:1}
  expect(migrateEnvelope(envelope,3,{1:d=>Number(d)+1,2:d=>Number(d)*3})).toEqual({ok:true,value:{schemaVersion:3,savedAtMs:0,data:6}})
  expect(migrateEnvelope({...envelope,schemaVersion:CURRENT_SCHEMA+1})).toEqual({ok:false,error:'FUTURE_SCHEMA'})
  expect(migrateEnvelope(envelope,2,{})).toEqual({ok:false,error:'MISSING_MIGRATION'})
})

it('weighted ratio is independent of tracker count and rounds down',()=>{
  const f={...feed,habits_done:1,habits_total:3,habits_points_done:1,habits_points_total:6}
  const first=run(initial(),{type:'CLAIM_SHTAB_DAY',day,feedDay:f,claimed:[],serverToday:day})
  expect(first.claims.find(c=>c.key.startsWith('habits:'))?.ratio).toBe(.1666)
  const heavy=run(initial(),{type:'CLAIM_SHTAB_DAY',day,feedDay:{...f,habits_points_done:3},claimed:[],serverToday:day})
  expect(heavy.claims.find(c=>c.key.startsWith('habits:'))?.ratio).toBe(.5)
})
it('old count-based claim is never recalculated or clawed back; only a positive weighted difference is paid',()=>{
  const s=initial(),key='habits:'+day
  s.localClaims[key]=.6666;s.habitSlots[day]='credits';s.habitMultipliers[day]=1.02
  const f={...feed,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:1,habits_points_done:3}
  const old=run(s,{type:'CLAIM_SHTAB_DAY',day,feedDay:f,claimed:[{key,ratio:.6666}],serverToday:day})
  expect(old.claims).toEqual([]);expect(old.reward).toEqual(zeroAmounts());expect(old.state.localClaims[key]).toBe(.6666)
  const top=run(old.state,{type:'CLAIM_SHTAB_DAY',day,feedDay:{...f,habits_done:3,habits_points_done:6},claimed:[{key,ratio:.6666}],serverToday:day})
  expect(top.claims).toEqual([{key,day,ratio:1}])
  expect(top.reward.credits).toBeCloseTo(5*120*(1-.6666)*1.02)
  expect(top.reward.crystals).toBeCloseTo(10*(1-.6666)*1.02)
})

it.each([
 [false,false,[]],
 [true,false,['sleep']],
 [false,true,['bedtime']],
 [true,true,['sleep','bedtime','chest-ideal-sleep']],
] as const)('pays only green wake/bedtime targets: wake=%s bed=%s',(wake,bed,keys)=>{
 const f={...feed,wake_before_target:wake,bed_before_target:bed,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 const result=run(initial(),{type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay:f,claimed:[]})
 expect(result.claims.map(c=>c.key)).toEqual(keys.map(key=>key+':'+day))
 const shares=Number(wake)+Number(bed),multiplier=1+config.wellbeing.streakRate
 expect(result.reward.crystals).toBeCloseTo(shares*config.wellbeing.crystals/2*multiplier+(wake&&bed?config.idealSleep.crystals:0))
 const hours=currenciesA.reduce((sum,c)=>sum+result.reward[c]/hourlyRate(c,1,config),0)
 expect(hours).toBeCloseTo(shares*config.wellbeing.hours/2*multiplier*config.bagValueScale)
 if(!shares)expect(result.reward).toEqual(zeroAmounts())
})
it('retains sleep receipts for wake rewards and requires a recorded sleep for both shares',()=>{
 const f={...feed,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 for(const local of [false,true]){
  const s=initial();if(local)s.localClaims['sleep:'+day]=1
  const result=run(s,{type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay:f,claimed:local?[]:[{key:'sleep:'+day}]})
  expect(result.claims).toEqual([]);expect(result.reward).toEqual(zeroAmounts())
 }
 for(const change of [{sleep_logged:false,bed_before_target:true},{wake_before_target:undefined}]){
  const result=run(initial(),{type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay:{...f,...change},claimed:[]})
  expect(result.claims).toEqual([]);expect(result.reward).toEqual(zeroAmounts())
 }
})
