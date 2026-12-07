import { describe, expect, it } from 'vitest'
import { adjacent, createBoard, legalMoves, matches, playMove } from './index'
describe('match3',()=>{
  it('starts playable and without matches across seeds',()=>{
    for(let seed=0;seed<100;seed++){
      const b=createBoard(seed)
      expect(b.cells).toHaveLength(36)
      expect(matches(b.cells)).toEqual([])
      expect(legalMoves(b.cells).length).toBeGreaterThan(0)
    }
  })
  it('replays deterministic cascades and keeps input intact',()=>{
    let b=createBoard(42)
    let cascade=false
    for(let i=0;i<200;i++){
      const move=legalMoves(b.cells)[0]!
      const snapshot=JSON.stringify(b)
      const r=playMove(b,move)!
      expect(r).toEqual(playMove(b,move))
      expect(JSON.stringify(b)).toBe(snapshot)
      expect(r.collected.reduce((a,c)=>a+c,0)).toBeGreaterThanOrEqual(3)
      expect(matches(r.board.cells)).toEqual([])
      expect(legalMoves(r.board.cells).length).toBeGreaterThan(0)
      cascade ||= r.cascades>1
      b=r.board
    }
    expect(cascade).toBe(true)
  })
  it('rejects invalid and non-matching swaps',()=>{
    const b=createBoard(1)
    expect(adjacent(5,6)).toBe(false)
    expect(playMove(b,{from:-1,to:0})).toBeNull()
    expect(playMove(b,{from:0,to:35})).toBeNull()
    const legal=legalMoves(b.cells)
    const invalid=Array.from({length:30},(_,from)=>({from,to:from+6})).find(m=>!legal.some(x=>x.from===m.from&&x.to===m.to))!
    expect(playMove(b,invalid)).toBeNull()
  })
})
