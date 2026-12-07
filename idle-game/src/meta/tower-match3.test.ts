import { expect,it } from 'vitest'
import { createMatch3Board,match3LegalMoves,playMatch3Move } from '../engines'
import { economyConfig,hourlyRate } from './economy/config'
import { match3Seed,match3Injections,match3Rewards,towerBoardPlaybackScale,type TowerMatch3Move } from './tower-match3'
import { towerSeed } from './tower'
const config=economyConfig
const gap=Math.ceil(config.tower.match3.minMoveGapMs/config.battle.tickMs)*config.battle.tickMs
function fixture(count=200){
  let board=createMatch3Board(match3Seed(1))
  const moves:TowerMatch3Move[]=[]
  const counts:number[][]=[]
  for(let i=0;i<count;i++){
    const move=match3LegalMoves(board.cells)[0]!
    const result=playMatch3Move(board,move)!
    moves.push({...move,tMs:config.battle.tickMs+i*gap})
    counts.push([...result.collected]);board=result.board
  }
  return {moves,counts}
}
it('uses an independent deterministic floor seed',()=>{
  expect(match3Seed(1)).not.toBe(towerSeed(1))
  expect(match3Seed(1)).not.toBe(match3Seed(2))
  expect(match3Seed(1)).toBe(match3Seed(1))
})
it.each([[3000,.1],[5200,.1],[9500,.1583333333],[90000,1]])('chooses playback scale for a %i ms battle',(duration,scale)=>{
  expect(towerBoardPlaybackScale(duration)).toBeCloseTo(scale,8)
})
it('accepts exactly 100 ms between moves and rejects a shorter gap',()=>{
  const {moves:[first,second]}=fixture(2)
  expect(second!.tMs-first!.tMs).toBe(100)
  expect(match3Injections(1,[first!,second!])).not.toBeNull()
  expect(match3Injections(1,[first!,{...second!,tMs:first!.tMs+99}])).toBeNull()
})
it('rejects malformed timings, length and illegal swaps',()=>{
  const {moves}=fixture(2)
  const first=moves[0]!,second=moves[1]!
  for(const tMs of [0,-100,1,NaN,Infinity,config.battle.limitMs+config.battle.tickMs]){
    expect(match3Injections(1,[{...first,tMs}])).toBeNull()
  }
  expect(match3Injections(1,[first,{...second,tMs:first.tMs}])).toBeNull()
  expect(match3Injections(1,[first,{...second,tMs:first.tMs-config.battle.tickMs}])).toBeNull()
  expect(match3Injections(1,Array(201).fill(first))).toBeNull()
  for(const move of [{from:-1,to:0},{from:0,to:36},{from:5,to:6},{from:0,to:0},{from:0.5,to:1}]){
    expect(match3Injections(1,[{...first,...move}])).toBeNull()
  }
  const board=createMatch3Board(match3Seed(1))
  const legal=match3LegalMoves(board.cells)
  const invalid=Array.from({length:30},(_,from)=>({from,to:from+6})).find(m=>!legal.some(x=>x.from===m.from&&x.to===m.to))!
  expect(match3Injections(1,[{...first,...invalid}])).toBeNull()
  expect(match3Rewards(1,[{...first,tMs:0}],1000,10)).toBeNull()
})
it('caps injections and rewards, ignores moves at or after battle end for rewards',()=>{
  const {moves,counts}=fixture()
  const before=JSON.stringify(moves)
  const injections=match3Injections(1,moves)!
  let remaining=100
  const expected=moves.flatMap((m,i)=>{
    const amount=Math.min(remaining,counts[i]![0]!*2);remaining-=amount
    return amount?[{tMs:m.tMs,amount}]:[]
  })
  expect(injections).toEqual(expected)
  expect(injections.reduce((n,x)=>n+x.amount,0)).toBe(100)
  const chapter=11
  const reward=match3Rewards(1,moves,config.battle.limitMs,chapter)!
  expect(reward).toEqual({credits:hourlyRate('credits',chapter,config)*.1,heroXp:hourlyRate('heroXp',chapter,config)*.1,essence:hourlyRate('essence',chapter,config)*.1,equipXp:20,crystals:0})
  expect(match3Rewards(1,moves,moves[0]!.tMs,chapter)).toEqual({credits:0,heroXp:0,essence:0,equipXp:0,crystals:0})
  const first=counts[0]!
  expect(match3Rewards(1,moves,moves[1]!.tMs,chapter)).toEqual({credits:hourlyRate('credits',chapter,config)*Math.min(.1,first[1]!*.005),heroXp:hourlyRate('heroXp',chapter,config)*Math.min(.1,first[2]!*.005),essence:hourlyRate('essence',chapter,config)*Math.min(.1,first[3]!*.005),equipXp:Math.min(20,first[4]!),crystals:0})
  expect(JSON.stringify(moves)).toBe(before)
})
