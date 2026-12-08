import { expect, it } from 'vitest'
import { DAY_MS, gameDayKeyFallback, next } from '../core'
import { applyCommand, compartmentIds, createInitialState, economyConfig, trainingAttempt,trainingZone,type Command } from './index'
import { currenciesA } from './economy/config'
function simulate(seed: number,zones:number,attempts:number) {
  let state = createInitialState(seed, 0), habitRng=seed
  const totals = { training: 0, shtab: 0, afk: 0 }
  function step(cmd: Command, now: number, source?: keyof typeof totals) {
    const result = applyCommand(state, cmd, now, economyConfig)
    if (!result.ok) throw new Error(result.error)
    state = result.value.state
    if (source) totals[source] += currenciesA.reduce((sum, currency) => sum + result.value.reward[currency], 0)
  }
  for (let n=0;n<28;n++) {
    const base=(n+1)*DAY_MS,day=gameDayKeyFallback(base),weekday=n%7
    const hours=zones===1?[8]:zones===2?[8,20]:[8,14,20]
    for(const h of hours)for(let a=0;a<attempts;a++){
      const now=base+(h-5)*3600000,id=day+'-'+h+'-'+a
      step({type:'START_TRAINING',id,day,correctedNowMs:now,attempt:trainingAttempt(state,day,trainingZone(now))},now)
      for(let index=0;index<state.training!.games.length;index++){
        const game=state.training!.games[index]!,p=state.brain[game]!
        step({type:'TRAINING_ROUND',id,index,game,serverToday:day,round:{rank:p.rank,difficulty:p.difficulty,q:.8,passedAntiAfk:true,durationMs:1000,interrupted:false}},now,'training')
      }
    }
    const now=base+17*3600000
    const completed=[.9,.7,.5].map(probability=>{const draw=next(habitRng);habitRng=draw.nextState;return draw.value<probability})
    const points=completed.reduce((sum,done,index)=>sum+(done?index+1:0),0)
    step({type:'CLAIM_SHTAB_DAY',day,serverToday:day,claimed:[],feedDay:{
      day, workout_done:n%2===0,workout_is_pr:n%14===0,sleep_logged:weekday<5,
      bed_before_target:weekday<5,wake_before_target:weekday<5,habits_done:completed.filter(Boolean).length,habits_total:3,habits_points_done:points,habits_points_total:6,main_task_done:weekday<5,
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
it('28-day economy simulation is deterministic and meets every income share target', () => {
  const scenarios=[{name:'1 zone',zones:1,attempts:1},{name:'2 zones',zones:2,attempts:1},{name:'3 zones',zones:3,attempts:1},{name:'3 zones × 2',zones:3,attempts:2}]
  const results=scenarios.map(s=>({scenario:s.name,rows:simulate(42,s.zones,s.attempts)}))
  console.table(results.map(s=>({scenario:s.scenario,...Object.fromEntries(s.rows.map(r=>[r.source,r.percent]))})))
  const rows=results[1]!.rows
  expect(rows).toEqual(simulate(42,2,1))
  expect(rows.reduce((sum,r)=>sum+r.percent,0)).toBeCloseTo(100,1)
  expect(rows.every(r=>r.income>0)).toBe(true)
  for (const row of rows) expect(row.within, row.source + ': ' + row.percent + '% outside ' + row.target + '%').toBe(true)
})
