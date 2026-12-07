import { dayOrdinal,type GameDay } from '../core'
import { economyConfig,type EconomyConfig } from './economy/config'
import { activeSeason } from './seasons'
import { compartmentEffect } from './ship'
import type { SaveState } from './state'
import type { TrainingRound } from './training-types'

export interface NeurosyncState { day:GameDay|null; bestQ:number }
export const initialNeurosync=():NeurosyncState=>({day:null,bestQ:0})
export function neurosyncBonus(state:Pick<SaveState,'neurosync'|'compartments'>,day:GameDay,config:EconomyConfig=economyConfig):number{
  return state.neurosync.day===day?(compartmentEffect('synchronizer',state.compartments.synchronizer,config)+activeSeason(day,config).neuroCapBonus)*state.neurosync.bestQ:0
}
// Raw training q, not the weighted economy reward. Failed anti-AFK rounds contribute zero.
export function neurosyncQuality(rounds:readonly TrainingRound[]):number{
  return rounds.reduce((sum,r)=>sum+(r.passedAntiAfk?r.q:0),0)/Math.max(1,rounds.length)
}
// These helpers mutate only an isolated command draft. Never roll back the day.
export function resetNeurosync(state:Pick<SaveState,'neurosync'>,day:GameDay){
  if(state.neurosync.day!==null&&dayOrdinal(day)>dayOrdinal(state.neurosync.day))state.neurosync={day,bestQ:0}
}
export function recordNeurosync(state:Pick<SaveState,'neurosync'>,day:GameDay,q:number):boolean{
  if(!Number.isFinite(dayOrdinal(day))||!Number.isFinite(q)||q<0||q>1)return false
  if(state.neurosync.day!==null&&dayOrdinal(day)<dayOrdinal(state.neurosync.day))return false
  const previous=state.neurosync.day===day?state.neurosync.bestQ:0
  state.neurosync={day,bestQ:Math.max(previous,q)}
  return q>previous
}
