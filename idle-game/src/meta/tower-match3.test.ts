import { expect,it } from 'vitest'
import { createMatch3Board,match3LegalMoves,playMatch3Move } from '../engines'
import { economyConfig } from './economy/config'
import { boardEffectKinds } from '../core'
import { match3Seed,match3BoardEffects,towerBoardPlaybackScale,type TowerMatch3Move } from './tower-match3'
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
  expect(match3BoardEffects(1,[first!,second!])).not.toBeNull()
  expect(match3BoardEffects(1,[first!,{...second!,tMs:first!.tMs+99}])).toBeNull()
})
it('rejects malformed timings, length and illegal swaps',()=>{
  const {moves}=fixture(2)
  const first=moves[0]!,second=moves[1]!
  for(const tMs of [0,-100,1,NaN,Infinity,config.battle.limitMs+config.battle.tickMs]){
    expect(match3BoardEffects(1,[{...first,tMs}])).toBeNull()
  }
  expect(match3BoardEffects(1,[first,{...second,tMs:first.tMs}])).toBeNull()
  expect(match3BoardEffects(1,[first,{...second,tMs:first.tMs-config.battle.tickMs}])).toBeNull()
  expect(match3BoardEffects(1,Array(201).fill(first))).toBeNull()
  for(const move of [{from:-1,to:0},{from:0,to:36},{from:5,to:6},{from:0,to:0},{from:0.5,to:1}]){
    expect(match3BoardEffects(1,[{...first,...move}])).toBeNull()
  }
  const board=createMatch3Board(match3Seed(1))
  const legal=match3LegalMoves(board.cells)
  const invalid=Array.from({length:30},(_,from)=>({from,to:from+6})).find(m=>!legal.some(x=>x.from===m.from&&x.to===m.to))!
  expect(match3BoardEffects(1,[{...first,...invalid}])).toBeNull()
})
it('caps every effect, preserving tick and tile order',()=>{
  const {moves}=fixture()
  const before=JSON.stringify(moves)
  const effects=match3BoardEffects(1,moves)!
  const totals=boardEffectKinds.map(kind=>effects.filter(e=>e.kind===kind).reduce((sum,effect)=>sum+effect.amount,0))
  expect(totals).toEqual([50,12.5,15,45,7.5])
  expect(boardEffectKinds.map(kind=>config.tower.match3.tiles[kind].cap/config.tower.match3.tiles[kind].perTile))
    .toEqual([50,25,30,30,15])
  expect(effects).toEqual([...effects].sort((a,b)=>a.tMs-b.tMs||boardEffectKinds.indexOf(a.kind)-boardEffectKinds.indexOf(b.kind)))
  expect(effects.filter(effect=>effect.kind==='heal').every(effect=>effect.amount===1.5)).toBe(true)
  expect(JSON.stringify(moves)).toBe(before)
})
