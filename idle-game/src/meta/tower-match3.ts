import { boardEffectKinds,next,type BoardEffect } from '../core'
import { createMatch3Board,playMatch3Move,type Match3Move } from '../engines'
import { economyConfig,type EconomyConfig } from './economy/config'

export interface TowerMatch3Move extends Match3Move { readonly tMs:number }
export const match3Seed=(floor:number)=>next((floor^0x6d617463)>>>0).nextState

export function towerBoardPlaybackScale(durationMs:number,config:EconomyConfig=economyConfig){
  const {boardTargetMs,boardMinTimeScale,boardMaxTimeScale}=config.tower.match3
  return Math.min(boardMaxTimeScale,Math.max(boardMinTimeScale,durationMs/boardTargetMs))
}

export function match3BoardEffects(floor:number,moves:readonly TowerMatch3Move[],config:EconomyConfig=economyConfig):BoardEffect[]|null{
  const rules=config.tower.match3
  if(!Array.isArray(moves)||moves.length>rules.maxMoves)return null
  let board=createMatch3Board(match3Seed(floor))
  let previous:number|undefined
  const remaining=boardEffectKinds.map(kind=>rules.tiles[kind].cap)
  const effects:BoardEffect[]=[]
  for(const move of moves){
    if(!move||!Number.isSafeInteger(move.tMs)||move.tMs<=0||move.tMs%config.battle.tickMs!==0||
      move.tMs>config.battle.limitMs||(previous!==undefined&&move.tMs-previous<rules.minMoveGapMs))return null
    const result=playMatch3Move(board,move)
    if(!result)return null
    for(const [index,kind] of boardEffectKinds.entries()){
      const {perTile}=rules.tiles[kind]
      const amount=Math.min(remaining[index]!,result.collected[index]!*perTile)
      remaining[index]!-=amount
      if(kind==='heal'){
        // Reevaluate the lowest living HP fraction after every tile.
        for(let left=amount;left>0;left-=perTile)effects.push({tMs:move.tMs,kind,amount:Math.min(left,perTile)})
      }else if(amount>0)effects.push({tMs:move.tMs,kind,amount})
    }
    board=result.board
    previous=move.tMs
  }
  return effects
}
