import { next } from '../core'
import { createMatch3Board, playMatch3Move, type Match3Move, type EnergyInjection } from '../engines'
import { economyConfig, hourlyRate, type EconomyConfig } from './economy/config'

export interface TowerMatch3Move extends Match3Move { readonly tMs:number }
export interface BoardReward { credits:number; heroXp:number; essence:number; equipXp:number }
export const match3Seed=(floor:number)=>next((floor^0x6d617463)>>>0).nextState

export function towerBoardPlaybackScale(durationMs:number,config:EconomyConfig=economyConfig){
  const {boardTargetMs,boardMinTimeScale,boardMaxTimeScale}=config.tower.match3
  return Math.min(boardMaxTimeScale,Math.max(boardMinTimeScale,durationMs/boardTargetMs))
}

function collect(floor:number,moves:readonly TowerMatch3Move[],config:EconomyConfig){
  const c=config.tower.match3
  if(!Array.isArray(moves)||moves.length>c.maxMoves)return null
  let board=createMatch3Board(match3Seed(floor))
  let previous:number|undefined
  const collected:{tMs:number;counts:readonly number[]}[]=[]
  for(const move of moves){
    if(!move||!Number.isSafeInteger(move.tMs)||move.tMs<=0||move.tMs%config.battle.tickMs!==0||move.tMs>config.battle.limitMs||
      (previous!==undefined&&move.tMs-previous<c.minMoveGapMs))return null
    const result=playMatch3Move(board,move)
    if(!result)return null
    collected.push({tMs:move.tMs,counts:result.collected})
    board=result.board;previous=move.tMs
  }
  return collected
}
export function match3Injections(floor:number,moves:readonly TowerMatch3Move[],config:EconomyConfig=economyConfig):EnergyInjection[]|null{
  const collected=collect(floor,moves,config)
  if(!collected)return null
  const c=config.tower.match3
  let remaining=c.energyCap
  const injections:EnergyInjection[]=[]
  for(const {tMs,counts} of collected){
    const amount=Math.min(remaining,counts[0]!*c.energyPerTile)
    if(amount>0){injections.push({tMs,amount});remaining-=amount}
  }
  return injections
}
export function match3Rewards(floor:number,moves:readonly TowerMatch3Move[],durationMs:number,chapter:number,config:EconomyConfig=economyConfig){
  const collected=collect(floor,moves,config)
  if(!collected)return null
  const c=config.tower.match3
  const totals=[0,0,0,0,0]
  for(const {tMs,counts} of collected){
    if(tMs>=durationMs)break
    for(let i=0;i<5;i++)totals[i]=totals[i]!+counts[i]!
  }
  const hours=(i:number)=>Math.min(c.resourceHoursCap,totals[i]!*c.resourceHoursPerTile)
  return {credits:hourlyRate('credits',chapter,config)*hours(1),heroXp:hourlyRate('heroXp',chapter,config)*hours(2),essence:hourlyRate('essence',chapter,config)*hours(3),equipXp:Math.min(c.equipXpCap,totals[4]!*c.equipXpPerTile),crystals:0}
}
