import { next } from '../../../core'
import type { BrainGameEngine } from '../contracts'
import { memoryGenerate } from './generate'
import type { MemoryEvent,MemoryProjection,MemoryRound,MemoryStats,SwapEvent } from './types'
export const MEMORY_REVEAL_MS=650
export function projectMemory(round:MemoryRound,events:readonly MemoryEvent[]):MemoryProjection {
  const board=[...round.cards],seen=new Set<number>(round.rank===5?board.map(c=>c.id):[])
  const found=new Set<number>(),open:number[]=[],swaps:SwapEvent[]=[]
  let closeAt:number|null=null,ended=false,elapsed=0,errors=0,memoryErrors=0,possibleMemoryErrors=0,turns=0,rng=round.swapSeed
  let known=true
  function draw(n:number){const v=next(rng);rng=v.nextState;return Math.floor(v.value*n)}
  function settle(atMs:number){
    open.length=0;closeAt=null
    if(round.rank!==4)return
    const available=board.flatMap((card,index)=>found.has(card.id)?[]:[index])
    if(available.length<2)return
    const from=available.splice(draw(available.length),1)[0]!,to=available[draw(available.length)]!
    const a=board[from]!,b=board[to]!
    board[from]=b;board[to]=a
    swaps.push({type:'swap',atMs,from,to,cards:[a.id,b.id]})
  }
  for(const event of events){
    if(ended||!Number.isFinite(event.atMs)||event.atMs<elapsed)continue
    elapsed=Math.min(event.atMs,round.limitMs)
    if(closeAt!==null&&closeAt<=elapsed)settle(closeAt)
    if(event.atMs>=round.limitMs){ended=true;break}
    if(event.type!=='flip'||closeAt!==null||!Number.isInteger(event.index))continue
    const card=board[event.index]
    if(!card||found.has(card.id)||open.includes(card.id))continue
    if(open.length===0)known=true
    known=known&&seen.has(card.id)
    seen.add(card.id);open.push(card.id)
    if(open.length!==round.groupSize)continue
    turns++
    if(known)possibleMemoryErrors++
    const members=open.map(id=>board.find(c=>c.id===id)!)
    if(members.every(c=>c.group===members[0]!.group)){
      for(const id of open)found.add(id)
      open.length=0
      if(found.size===board.length)ended=true
    }else{
      errors++
      if(known)memoryErrors++
      closeAt=elapsed+MEMORY_REVEAL_MS
      if(round.maxErrors!==null&&errors>round.maxErrors)ended=true
    }
  }
  const stats:MemoryStats={found:found.size/round.groupSize,total:board.length/round.groupSize,errors,memoryErrors,possibleMemoryErrors,durationMs:elapsed,turns,complete:found.size===board.length}
  return {board,open,found:[...found],swaps,closeAt,ended,stats}
}
export function memoryResult(round:MemoryRound,events:readonly MemoryEvent[]){
  const {stats}=projectMemory(round,events)
  const fraction=stats.found/stats.total
  const accuracy=1-stats.memoryErrors/Math.max(1,stats.possibleMemoryErrors)
  const speed=Math.min(1,round.limitMs/Math.max(1,stats.durationMs)*.5+.5)
  const q=Math.max(0,Math.min(1,accuracy*speed*(stats.complete?1:fraction)))
  const passedAntiAfk=fraction>=.5&&stats.turns>=Math.max(1,Math.ceil(stats.durationMs/10000))
  return {q,passedAntiAfk,stats}
}
export const memoryEngine:BrainGameEngine<MemoryRound,MemoryEvent,MemoryStats>={generate:memoryGenerate,result:memoryResult}
