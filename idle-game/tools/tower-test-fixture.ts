import { createMatch3Board, match3LegalMoves, playMatch3Move } from '../src/engines'
import { applyCommand, createInitialState, economyConfig, match3Seed, type TowerMatch3Move } from '../src/meta'

export const towerTestNow=1796601600000
export function towerTestState(level=100,stars=5) {
  let state=createInitialState(42,towerTestNow)
  const ids=['seira','gretta','lyra','mia','selena'] as const
  for(const id of ids){
    const result=applyCommand(state,{type:'dev-grant-hero',id},towerTestNow,undefined,undefined,true)
    if(!result.ok)throw Error(result.error)
    state=result.value.state
    state.heroes[id]!.level=level
    state.heroes[id]!.stars=stars
  }
  state.squad=[...ids]
  state.maxReachedChapter=11
  return state
}

export function towerTestMoves(floor=1,length=10):TowerMatch3Move[]{
  const tick=economyConfig.battle.tickMs
  const gap=Math.ceil(economyConfig.tower.match3.minMoveGapMs/tick)*tick
  let board=createMatch3Board(match3Seed(floor))
  return Array.from({length},(_,index)=>{
    const move=match3LegalMoves(board.cells)[0]!
    board=playMatch3Move(board,move)!.board
    return {...move,tMs:tick+gap*index}
  })
}
