import { activeSeason } from './events'
import { dayOrdinal, type GameDay } from '../core'
import type { SaveState, Claim } from './state'
import { allReward } from './economy/rewards'
import { economyConfig, zeroAmounts, type EconomyConfig } from './economy/config'
import { dailyTrainingGames,availableGames,trainingZones,type TrainingRound,type TrainingSlot,type TrainingStart,type TrainingRecord } from './training-types'
import { recordNeurosync,neurosyncQuality } from './neurosync'
import { recordPractice,validPractice } from './practice'
export type { TrainingRound,ActiveTraining,TrainingSlot,TrainingZone,TrainingStart,TrainingRecord } from './training-types'
export { availableGames,trainingZones } from './training-types'
export interface GameSession { id:string; day:GameDay; game:string; rank?:number; difficulty:number; q:number; duration_ms:number }
export function sessionId(state:SaveState){
  const seed=state.sessionSeed.toString(16).padStart(8,'0'),counter=(++state.sessionCounter).toString(16).padStart(12,'0')
  return seed+'-0000-4000-8000-'+counter
}
export function trainingHour(ms:number,config:EconomyConfig=economyConfig){
  return ((ms/3600000+config.training.utcOffsetHours)%24+24)%24
}
export function trainingZone(ms:number,config:EconomyConfig=economyConfig):TrainingSlot{
  const hour=trainingHour(ms,config)
  return trainingZones.find(z=>hour>=config.training.zones[z][0]!&&hour<config.training.zones[z][1]!)??'free'
}
// All five games are played daily; retain the legacy four-round selection for older rosters.
export function dailyGames(day:GameDay,games:readonly string[]=dailyTrainingGames):string[]{
  if(!games.length||games.length>8||new Set(games).size!==games.length)throw Error('Expected 1–8 distinct games')
  const ordinal=dayOrdinal(day)
  if(!Number.isFinite(ordinal))throw Error('Invalid training day')
  const priority:Record<string,number>={stroop:0,memory:1,hiddenrule:2,nback:3,navigator:3,tower:4}
  const order=[...games].sort((a,b)=>(priority[a]??2)-(priority[b]??2)||a.localeCompare(b))
  const mod=(n:number,m:number)=>((n%m)+m)%m
  const focus=order[mod(ordinal,order.length)]!
  const count=order.includes('tower')?5:4
  const selected=order.length<=count?[...order,...Array<string>(count-order.length).fill(focus)]:Array.from({length:count},(_,i)=>order[mod(ordinal*count+i,order.length)]!)
  return selected.sort((a,b)=>order.indexOf(a)-order.indexOf(b))
}
export const zoneCountKey=(day:GameDay,zone:TrainingSlot)=>day+':'+zone
export function trainingAttempt(state:SaveState,day:GameDay,zone:TrainingSlot){
  const count=state.zoneCounts[zoneCountKey(day,zone)]??0
  if(zone==='free')return count+1
  return Math.max(count,state.localClaims['training-'+zone+'-2:'+day]?2:state.localClaims['training-'+zone+':'+day]?1:0)+1
}
export function trainingScale(zone:TrainingSlot,attempt:number,config:EconomyConfig=economyConfig){
  return zone==='free'?0:attempt===1?1:attempt===2?config.training.repeat:config.training.further
}
export function trainingPreview(state:SaveState,zone:TrainingSlot,attempt:number,config:EconomyConfig=economyConfig,day?:GameDay){
  const scale=trainingScale(zone,attempt,config)
  const reward=allReward(state,config.training.hours*scale,config)
  reward.crystals=config.training.crystals*scale
  const multiplier=activeSeason(day,config).trainingMultiplier
  for(const key of Object.keys(reward) as (keyof typeof reward)[])reward[key]*=multiplier
  return reward
}
export function beginTraining(state:SaveState,cmd:TrainingStart,config:EconomyConfig){
  if(state.training&&state.training.rounds.length<state.training.games.length)return false
  if(!Number.isFinite(dayOrdinal(cmd.day))||!Number.isSafeInteger(cmd.correctedNowMs)||cmd.correctedNowMs<0||!cmd.id)return false
  const zone=trainingZone(cmd.correctedNowMs,config)
  if(cmd.attempt!==trainingAttempt(state,cmd.day,zone))return false
  const games=cmd.games??dailyGames(cmd.day)
  if((games.length!==4&&games.length!==5)||games.some(g=>!availableGames.some(a=>a===g)))return false
  state.training={id:cmd.id,day:cmd.day,zone,attempt:cmd.attempt,games:[...games],rounds:[],reward:null}
  return true
}
export function trainingQuality(rounds:TrainingRound[],config:EconomyConfig){
  const w=config.training.completionWeight
  return rounds.reduce((sum,r)=>sum+(r.passedAntiAfk?w+(1-w)*r.q:0),0)/Math.max(1,rounds.length)
}
export function recordTrainingRound(state:SaveState,cmd:TrainingRecord,nowDay:GameDay,config:EconomyConfig,completionDay:GameDay=nowDay){
  const t=state.training
  if(!t||t.id!==cmd.id||cmd.index!==t.rounds.length||cmd.index>=t.games.length||t.games[cmd.index]!==cmd.game||!validPractice(cmd.game,cmd.round))return null
  const reward=zeroAmounts(),claims:Claim[]=[]
  if(cmd.round.interrupted)return {reward,claims,sessions:[]}
  const {interrupted,...round}=cmd.round
  void interrupted
  t.rounds.push({...round,game:cmd.game})
  const sessions=recordPractice(state,t.day,cmd.game,cmd.round)
  if(t.rounds.length===t.games.length){
    const countKey=zoneCountKey(t.day,t.zone)
    state.zoneCounts[countKey]=Math.max(state.zoneCounts[countKey]??0,t.attempt)
    const key=t.zone==='free'||t.attempt>2?null:'training-'+t.zone+(t.attempt===2?'-2':'')+':'+t.day
    const delta=dayOrdinal(nowDay)-dayOrdinal(t.day)
    const duplicate=key!==null&&(state.localClaims[key]!==undefined||cmd.claimed?.some(c=>c.key===key))
    // Server only accepts today/yesterday claims; old rounds still count as practice.
    if(delta>=0&&delta<=1&&!duplicate){
      const quality=trainingQuality(t.rounds,config),base=trainingPreview(state,t.zone,t.attempt,config,completionDay)
      for(const c of Object.keys(reward) as (keyof typeof reward)[])reward[c]=base[c]*quality
      if(key&&quality>0){claims.push({key,day:t.day});state.localClaims[key]=1}
    }
    t.neurosyncImproved=recordNeurosync(state,completionDay,neurosyncQuality(t.rounds))
    t.reward={...reward}
  }
  return {reward,claims,sessions}
}
