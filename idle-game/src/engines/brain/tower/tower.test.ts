import { expect,it } from 'vitest'
import { towerBalls,towerDistances,towerKey,towerMove,towerOptimal,towerStates,type TowerState } from '../../../core'
import { towerGenerate,towerLength,towerResult,projectTower,type TowerRound,type TowerEvent } from '../../index'
const cap=[3,2,1],start:TowerState=[['red','blue','yellow'],[],[]]
it('BFS solves known pairs; all 36 three-ball and 264 four-ball states are mutually reachable',()=>{
  expect(towerOptimal(start,start,cap)).toBe(0)
  expect(towerOptimal(start,[['red','blue'],['yellow'],[]],cap)).toBe(1)
  expect(towerOptimal(start,[['red'],['yellow','blue'],[]],cap)).toBe(2)
  expect(towerMove(start,cap,0,0)).toBeNull()
  expect(towerMove([['red'],['blue','yellow'],[]],cap,0,1)).toBeNull()
  for(const capacity of [cap,[4,3,2]]){
    const states=towerStates(capacity,towerBalls.slice(0,capacity[0]))
    expect(states).toHaveLength(capacity===cap?36:264)
    expect(new Set(states.map(towerKey)).size).toBe(states.length)
    for(const s of states)if(towerDistances(s,capacity).size!==states.length)throw Error('Unreachable state')
  }
})
it('deterministic tasks across rank and difficulty bands, no adjacent repeats, three mental tasks at rank five',()=>{
  for(let rank=1;rank<=5;rank++)for(const d of [1,20,50,80,100]){
    const r=towerGenerate(42,rank,d),range=towerLength(rank,d)
    expect(r).toEqual(towerGenerate(42,rank,d))
    expect(r.tasks).toHaveLength(6)
    expect(r.tasks.filter(t=>t.mode==='mental')).toHaveLength(rank===5?3:0)
    r.tasks.forEach((t,i)=>{
      expect(towerOptimal(t.start,t.goal,r.capacity)).toBe(t.optimal)
      expect(t.optimal).toBeGreaterThanOrEqual(range.min);expect(t.optimal).toBeLessThanOrEqual(range.max)
      if(i)expect([towerKey(t.start),towerKey(t.goal)]).not.toEqual([towerKey(r.tasks[i-1]!.start),towerKey(r.tasks[i-1]!.goal)])
      if(t.mode==='mental'){expect(new Set(t.options).size).toBe(4);expect(t.options).toContain(t.optimal)}
    })
  }
})
function solve(r:TowerRound,events:TowerEvent[],extra=false,peek=false,fast=false){
  const p=projectTower(r,events),index=p.index,t=r.tasks[index]!,atMs=(events.at(-1)?.atMs??0)+10
  events.push({type:'start',index,atMs})
  let now=atMs+(fast?100:4000),board=t.start
  if(t.mode==='mental'){events.push({type:'guess',index,value:t.optimal,atMs:now});return}
  if(peek)events.push({type:'peek',index,atMs:now++})
  const distances=towerDistances(t.goal,r.capacity)
  function move(from:number,to:number){board=towerMove(board,r.capacity,from,to)!;events.push({type:'move',index,from,to,atMs:now++})}
  if(extra){
    outer:for(let from=0;from<3;from++)for(let to=0;to<3;to++){
      const next=towerMove(board,r.capacity,from,to)
      if(next&&towerKey(next)!==towerKey(t.goal)){move(from,to);move(to,from);break outer}
    }
  }
  while(towerKey(board)!==towerKey(t.goal)){
    const d=distances.get(towerKey(board))!
    outer:for(let from=0;from<3;from++)for(let to=0;to<3;to++){
      const next=towerMove(board,r.capacity,from,to)
      if(next&&distances.get(towerKey(next))===d-1){move(from,to);break outer}
    }
  }
}
it('scores optimal, extra moves, mental correct and peek penalty, no extra planning-time penalty',()=>{
  const r=towerGenerate(9,4,50),events:TowerEvent[]=[]
  solve(r,events,true,true)
  expect(projectTower(r,events).results[0]?.q).toBeCloseTo(r.tasks[0]!.optimal/(r.tasks[0]!.optimal+2)*.7)
  for(let i=1;i<6;i++)solve(r,events)
  expect(towerResult(r,events)).toMatchObject({passedAntiAfk:true,stats:{solved:6}})
  const mental=towerGenerate(5,5,50),mentalEvents:TowerEvent[]=[]
  for(let i=0;i<6;i++)solve(mental,mentalEvents)
  expect(towerResult(mental,mentalEvents).q).toBe(1)
  const normal=towerGenerate(9,1,1),fast:TowerEvent[]=[]
  solve(normal,fast,true,false,true)
  expect(projectTower(normal,fast).results[0]?.q).toBeCloseTo(normal.tasks[0]!.optimal/(normal.tasks[0]!.optimal+2))
})
it('fails at optimal+3, ignores illegal moves and mental movement, wrong guess scores zero',()=>{
  const r=towerGenerate(1,1,1),t=r.tasks[0]!,events:TowerEvent[]=[{type:'start',index:0,atMs:0}]
  let pair:[number,number]|undefined
  for(let from=0;from<3;from++)for(let to=0;to<3;to++){
    const next=towerMove(t.start,r.capacity,from,to)
    if(next&&towerKey(next)!==towerKey(t.goal))pair=[from,to]
  }
  expect(pair).toBeDefined()
  events.push({type:'move',index:0,from:0,to:0,atMs:1})
  for(let i=0;i<t.optimal+3;i++)events.push({type:'move',index:0,from:pair![i%2]!,to:pair![1-i%2]!,atMs:i+2})
  expect(projectTower(r,events).results[0]).toMatchObject({solved:false,moves:t.optimal+3,q:0})
  const base=towerGenerate(1,5,50),task=base.tasks.find(t=>t.mode==='mental')!,mental={...base,tasks:[task,...base.tasks.filter(t=>t!==task)]}
  const inputs:TowerEvent[]=[{type:'start',index:0,atMs:0},{type:'move',index:0,from:0,to:1,atMs:1},{type:'guess',index:0,value:task.options.find(n=>n!==task.optimal)!,atMs:2}]
  expect(projectTower(mental,inputs).results[0]).toMatchObject({moves:0,q:0,solved:false})
})
