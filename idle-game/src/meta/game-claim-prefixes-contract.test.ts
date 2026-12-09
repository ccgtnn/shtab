import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { createInitialState } from './index'
import { DAY_MS,dayOrdinal } from '../core'
import { economyConfig } from './economy/config'
import { shtabReward } from './shtab'
import { beginTraining,recordTrainingRound,trainingZones } from './training'
import type { Claim,FeedDay } from './state'

it('matches the SQL allowlist to every Shtab and training claim, plus explicit legacy keys',()=>{
 const day='2026-12-09',prefixes=new Set<string>()
 const collect=(claims:Claim[])=>{for(const claim of claims)prefixes.add(claim.key.split(':')[0]!)}
 // Exercise independent fact branches and every configured sleep-week threshold.
 for(let mask=0;mask<64;mask++)for(const sleepWeek of [0,...economyConfig.sleepWeek.map(b=>b.nights)]){
  const feed:FeedDay={day,sleep_logged:!!(mask&1),bed_before_target:!!(mask&2),wake_before_target:!!(mask&4),
   workout_done:!!(mask&8),workout_is_pr:!!(mask&16),main_task_done:!!(mask&32),sleep_week:sleepWeek,
   habits_done:1,habits_total:2,habits_points_done:1,habits_points_total:2,pushups:1,squats:1,task_weight_done:1}
  collect(shtabReward(createInitialState(42,0),feed,[],economyConfig).claims)
 }
 expect(prefixes.size).toBe(15)
 for(const zone of trainingZones){
  const state=createInitialState(42,0)
  const correctedNowMs=dayOrdinal(day)*DAY_MS+(economyConfig.training.zones[zone][0]!-economyConfig.training.utcOffsetHours)*3600000
  // Include unrewarded third attempts: only the first two produce server claims.
  for(const attempt of [1,2,3]){
   const id=zone+attempt
   expect(beginTraining(state,{type:'START_TRAINING',id,day,attempt,correctedNowMs},economyConfig)).toBe(true)
   for(const [index,game] of state.training!.games.entries()){
    const result=recordTrainingRound(state,{type:'TRAINING_ROUND',id,index,game,
     round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:false}},day,economyConfig)
    expect(result).not.toBeNull()
    collect(result!.claims)
   }
  }
 }
 expect(prefixes.size).toBe(21)
 const sql=readFileSync('supabase/migrations/20261209213000_tasks_weight.sql','utf8')
 const allowlist=sql.match(/if week_prefix not in \(([\s\S]*?)\) then/)
 expect(allowlist).not.toBeNull()
 const allowed=[...allowlist![1]!.matchAll(/'([^']+)'/g)].map(m=>m[1]!)
 // Only this retired producer may remain allowed for frozen legacy envelopes.
 const legacy=['sleep-streak']
 expect(new Set(allowed)).toEqual(new Set([...prefixes,...legacy]))
 expect(allowed.length).toBe(prefixes.size+legacy.length)
})
