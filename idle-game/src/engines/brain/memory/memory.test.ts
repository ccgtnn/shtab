import { expect,it } from 'vitest'
import { memoryGenerate,projectMemory,memoryResult,related,similarity,type MemoryEvent } from '../../index'
it('generates deterministic rank/difficulty grids with increasingly similar cards',()=>{
  const low=memoryGenerate(42,1,1),high=memoryGenerate(42,1,100)
  expect(low).toEqual(memoryGenerate(42,1,1))
  expect([low.columns,low.rows,high.columns,high.rows]).toEqual([3,4,6,6])
  expect([low.limitMs,high.limitMs]).toEqual([180000,90000])
  const twins=(r:typeof low)=>r.cards.filter(c=>r.cards.some(o=>o.group!==c.group&&similarity(c.face,o.face)===3)).length/r.cards.length
  expect(twins(high)).toBeGreaterThan(twins(low))
})
it('association groups match uniquely and have different colors and patterns',()=>{
  for(const d of [1,40,100]){
    const round=memoryGenerate(42,2,d)
    for(const card of round.cards){
      const matches=round.cards.filter(c=>c.id!==card.id&&related(2,c.face,card.face))
      expect(matches.map(c=>c.group)).toEqual([card.group])
    }
  }
})
it('triples fit every grid and match exactly three cards',()=>{
  for(const d of [1,25,50,75,100]){
    const r=memoryGenerate(42,3,d)
    expect(r.cards.length%3).toBe(0)
    for(const card of r.cards)expect(r.cards.filter(c=>related(3,c.face,card.face))).toHaveLength(3)
    const indexes=r.cards.flatMap((c,i)=>c.group===0?[i]:[])
    const events=indexes.map((index,i):MemoryEvent=>({type:'flip',index,atMs:i*100}))
    expect(projectMemory(r,events.slice(0,2)).stats.found).toBe(0)
    expect(projectMemory(r,events).stats.found).toBe(1)
  }
})
it('swaps two closed cards after a miss deterministically',()=>{
  const r=memoryGenerate(42,4,1),a=0,b=r.cards.findIndex(c=>c.group!==r.cards[0]!.group)
  const events:MemoryEvent[]=[{type:'flip',index:a,atMs:0},{type:'flip',index:b,atMs:100},{type:'tick',atMs:800}]
  const p=projectMemory(r,events)
  expect(p).toEqual(projectMemory(r,events))
  expect(p.swaps).toHaveLength(1)
  const swap=p.swaps[0]!
  expect(p.board[swap.from]?.id).toBe(r.cards[swap.to]?.id)
  expect(p.board[swap.to]?.id).toBe(r.cards[swap.from]?.id)
  expect(p.open).toEqual([])
})
it('does not punish first exposures; counts only fully known misses',()=>{
  const r=memoryGenerate(42,1,1),b=r.cards.findIndex(c=>c.group!==r.cards[0]!.group)
  const first:MemoryEvent[]=[{type:'flip',index:0,atMs:0},{type:'flip',index:b,atMs:100},{type:'tick',atMs:800}]
  expect(projectMemory(r,first).stats).toMatchObject({errors:1,memoryErrors:0,possibleMemoryErrors:0})
  const second:MemoryEvent[]=[...first,{type:'flip',index:0,atMs:900},{type:'flip',index:b,atMs:1000}]
  expect(projectMemory(r,second).stats).toMatchObject({errors:2,memoryErrors:1,possibleMemoryErrors:1})
})
it('perfect matching yields q=1 and timeout scales by fraction',()=>{
  const r=memoryGenerate(42,1,1),events:MemoryEvent[]=[]
  for(let group=0;group<r.cards.length/2;group++){
    for(const index of r.cards.flatMap((c,i)=>c.group===group?[i]:[]))events.push({type:'flip',index,atMs:events.length*100})
  }
  expect(memoryResult(r,events)).toMatchObject({q:1,passedAntiAfk:true})
  expect(memoryResult(r,[...events.slice(0,2),{type:'tick',atMs:r.limitMs}])).toMatchObject({q:1/6,passedAntiAfk:false})
})
it('flash starts with known cards, shorter preview and fewer allowed misses',()=>{
  const low=memoryGenerate(42,5,1),high=memoryGenerate(42,5,100)
  expect([low.previewMs,high.previewMs,low.maxErrors,high.maxErrors]).toEqual([3000,1500,12,4])
  const b=low.cards.findIndex(c=>c.group!==low.cards[0]!.group)
  expect(projectMemory(low,[{type:'flip',index:0,atMs:0},{type:'flip',index:b,atMs:100}]).stats.memoryErrors).toBe(1)
})

it('shared generator preserves original Memory domains and ordering',()=>{
  for(let rank=1;rank<=5;rank++)for(const d of [1,100]){
    const r=memoryGenerate(42,rank,d)
    expect(r.cards.every(c=>c.face.count<=3&&['solid','outline','stripe','dots'].includes(c.face.pattern))).toBe(true)
  }
})
