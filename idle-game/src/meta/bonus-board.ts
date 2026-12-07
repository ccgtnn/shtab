import { dayOrdinal,next,type GameDay } from '../core'
import { createMatch3Board,playMatch3Move,type Match3Board,type Match3Step } from '../engines'
import { economyConfig,hourlyRate,zeroAmounts,type Amounts,type EconomyConfig } from './economy/config'
import type { SaveState } from './state'
import { trainingZones,type TrainingZone } from './training-types'
import type { TowerMatch3Move } from './tower-match3'

export type BonusBoardCommand={type:'bonus-board';day:GameDay;zone:TrainingZone;moves:TowerMatch3Move[]}
export interface BonusBoardReward extends Amounts { equipXp:number }
interface BonusBoard {
  board:Match3Board
  durationMs:number
  counts:readonly number[]
  lastMs:number|null
  moves:number
}
export const bonusBoardKey=(day:GameDay,zone:TrainingZone)=>day+':'+zone
export function bonusBoardAvailable(state:SaveState,day:GameDay,zone:TrainingZone,sandbox=false){
  return Number.isFinite(dayOrdinal(day))&&trainingZones.includes(zone)&&!Object.hasOwn(state.bonusBoards,bonusBoardKey(day,zone))&&
    (sandbox||Object.hasOwn(state.localClaims,'training-'+zone+':'+day))
}

export function createBonusBoard(sessionSeed:number,day:GameDay,zone:TrainingZone,config:EconomyConfig=economyConfig):BonusBoard{
  const seed=next((sessionSeed^Math.imul(dayOrdinal(day),0x9e3779b1)^Math.imul(trainingZones.indexOf(zone)+1,0x6d617463))>>>0).nextState
  return {board:createMatch3Board(seed),durationMs:config.bonusBoard.baseMs,counts:[0,0,0,0,0],lastMs:null,moves:0}
}

export function playBonusBoard(state:BonusBoard,move:TowerMatch3Move,config:EconomyConfig=economyConfig):{state:BonusBoard;steps:readonly Match3Step[]}|null{
  const rules=config.bonusBoard
  if(!move||state.moves>=rules.maxMoves||!Number.isSafeInteger(move.tMs)||move.tMs<0||move.tMs>=state.durationMs||
    (state.lastMs!==null&&move.tMs-state.lastMs<rules.minMoveGapMs))return null
  const result=playMatch3Move(state.board,move)
  if(!result)return null
  const counts=state.counts.map((count,index)=>count+result.collected[index]!)
  const durationMs=rules.baseMs+Math.min(rules.extraMsCap,counts[0]!*rules.extraMsPerTile)
  return {state:{board:result.board,durationMs,counts,lastMs:move.tMs,moves:state.moves+1},steps:result.steps}
}

export function bonusBoardReward(state:BonusBoard,chapter:number,config:EconomyConfig=economyConfig):BonusBoardReward{
  const rules=config.bonusBoard
  const reward=zeroAmounts()
  for(const [index,currency] of (['credits','heroXp','essence'] as const).entries()){
    reward[currency]=hourlyRate(currency,chapter,config)*Math.min(rules.resourceHoursCap,state.counts[index+1]!*rules.resourceHoursPerTile)
  }
  return {...reward,equipXp:Math.min(rules.equipXpCap,state.counts[4]!*rules.equipXpPerTile)}
}

export function applyBonusBoard(state:SaveState,cmd:BonusBoardCommand,day:GameDay,config:EconomyConfig,sandbox:boolean){
  if(cmd.day!==day||!bonusBoardAvailable(state,cmd.day,cmd.zone,sandbox)||!Array.isArray(cmd.moves)||cmd.moves.length>config.bonusBoard.maxMoves)return null
  let board=createBonusBoard(state.sessionSeed,cmd.day,cmd.zone,config)
  for(const move of cmd.moves){
    const result=playBonusBoard(board,move,config)
    if(!result)return null
    board=result.state
  }
  const {equipXp,...reward}=bonusBoardReward(board,state.maxReachedChapter,config)
  if(!Number.isSafeInteger(state.equipment.equipXp+equipXp)||Object.values(reward).some(n=>!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER))return null
  state.equipment.equipXp+=equipXp
  state.bonusBoards[bonusBoardKey(cmd.day,cmd.zone)]={...reward,equipXp}
  return reward
}
