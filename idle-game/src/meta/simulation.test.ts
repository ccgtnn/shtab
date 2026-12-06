import { expect, it } from 'vitest'
import { DAY_MS, gameDayKeyFallback } from '../core'
import { applyCommand, compartmentIds, createInitialState, economyConfig, type Command, type TrainingRound } from './index'
import { currenciesA } from './economy/config'
function simulate(seed: number) {
  let state = createInitialState(seed, 0)
  const totals = { training: 0, shtab: 0, afk: 0 }
  const rounds: TrainingRound[] = ['a','b','c','d'].map(game => ({game,difficulty:10,q:.8,passedAntiAfk:true,durationMs:1000}))
  function step(cmd: Command, now: number, source?: keyof typeof totals) {
    const result = applyCommand(state, cmd, now, economyConfig)
    if (!result.ok) throw new Error(result.error)
    state = result.value.state
    if (source) totals[source] += currenciesA.reduce((sum, currency) => sum + result.value.reward[currency], 0)
  }
  for (let n=0;n<28;n++) {
    const now=(n+1)*DAY_MS, day=gameDayKeyFallback(now), weekday=n%7
    step({type:'COMPLETE_TRAINING',day,rounds,serverToday:day},now,'training')
    step({type:'CLAIM_SHTAB_DAY',day,serverToday:day,claimed:[],feedDay:{
      day, workout_done:n%2===0,workout_is_pr:n%14===0,sleep_logged:weekday<5,
      bed_before_target:weekday<5,habits_done:7,habits_total:10,main_task_done:weekday<5,
    }},now,'shtab')
    step({type:'COLLECT_AFK'},now,'afk')
    // Greedy: engines, storage, then remaining compartments, as long as affordable.
    for (const id of ['engines','storage',...compartmentIds.filter(id=>id!=='engines'&&id!=='storage')] as const) {
      for (;;) {
        const result=applyCommand(state,{type:'UPGRADE_COMPARTMENT',id},now,economyConfig)
        if (!result.ok) break
        state=result.value.state
      }
    }
  }
  const sum=totals.training+totals.shtab+totals.afk
  const ranges={training:[45,55],shtab:[25,40],afk:[10,25]} as const
  return (Object.keys(totals) as (keyof typeof totals)[]).map(source=>{
    const percent=totals[source]/sum*100, [min,max]=ranges[source]
    return {source,income:Math.round(totals[source]),percent:Number(percent.toFixed(2)),target:min+'–'+max,within:percent>=min&&percent<=max}
  })
}
it('28-day economy simulation is deterministic; reports target deviations without retuning', () => {
  const rows=simulate(42)
  console.table(rows)
  expect(rows).toEqual(simulate(42))
  expect(rows.reduce((sum,r)=>sum+r.percent,0)).toBeCloseTo(100,1)
  expect(rows.every(r=>r.income>0)).toBe(true)
  // A direct reward grants all three currencies, a bag slot only one. The initial
  // hypotheses therefore miss the Shtab target; report rather than silently change them.
  expect(rows.find(r=>r.source==='shtab')?.within).toBe(false)
})
