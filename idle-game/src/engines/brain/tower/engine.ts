import { towerKey,towerMove } from '../../../core'
import type { BrainGameEngine } from '../contracts'
import { towerGenerate } from './generate'
import { TOWER_PREVIEW_MS,TOWER_PEEK_MULTIPLIER,type TowerRound,type TowerEvent,type TowerTaskResult,type TowerProjection,type TowerStats } from './types'
export function projectTower(round:TowerRound,events:readonly TowerEvent[]):TowerProjection{
  let index=0,board=round.tasks[0]!.start,startedAt:number|null=null,last=-Infinity,moves=0,peeked=false
  const results:TowerTaskResult[]=[]
  function finish(solved:boolean){
    const task=round.tasks[index]!
    const q=solved?(task.mode==='mental'?1:task.optimal/Math.max(task.optimal,moves))*(peeked?TOWER_PEEK_MULTIPLIER:1):0
    results.push({solved,moves,optimal:task.optimal,q,peeked,mode:task.mode})
    index++;startedAt=null;moves=0;peeked=false
    if(round.tasks[index])board=round.tasks[index]!.start
  }
  for(const event of events){
    const task=round.tasks[index]
    if(!task||event.index!==index||!Number.isFinite(event.atMs)||event.atMs<0||event.atMs<last)continue
    if(event.type==='start'){
      if(startedAt!==null)continue
      startedAt=event.atMs;last=event.atMs;continue
    }
    if(startedAt===null)continue
    if(task.mode==='memory'&&event.atMs-startedAt<TOWER_PREVIEW_MS)continue
    if(event.type==='peek'){
      if(task.mode!=='memory')continue
      peeked=true
    }else if(event.type==='guess'){
      if(task.mode!=='mental'||!task.options.includes(event.value))continue
      finish(event.value===task.optimal)
    }else{
      if(task.mode==='mental')continue
      const next=towerMove(board,round.capacity,event.from,event.to)
      if(!next)continue
      board=next;moves++
      if(towerKey(board)===towerKey(task.goal))finish(true)
      else if(moves>=task.optimal+3)finish(false)
    }
    last=event.atMs
  }
  return {index,board,startedAt,moves,peeked,results,ended:index===round.tasks.length}
}
export function towerResult(round:TowerRound,events:readonly TowerEvent[]){
  const p=projectTower(round,events),start=events.find(e=>e.type==='start'&&e.index===0)?.atMs??0
  const stats:TowerStats={tasks:p.results,solved:p.results.filter(t=>t.solved).length,durationMs:Math.max(0,(events.at(-1)?.atMs??start)-start)}
  return {q:p.results.reduce((sum,t)=>sum+t.q,0)/round.tasks.length,passedAntiAfk:p.ended,stats}
}
export const towerEngine:BrainGameEngine<TowerRound,TowerEvent,TowerStats>={generate:towerGenerate,result:towerResult}
