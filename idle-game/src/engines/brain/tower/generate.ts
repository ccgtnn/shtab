import { next,towerBalls,towerStates,towerDistances,towerKey,type TowerState } from '../../../core'
import { clampDifficulty } from '../staircase'
import { TOWER_TASKS,type TowerMode,type TowerRound,type TowerTask } from './types'
export function towerLength(rank:number,difficulty:number){
  const min=rank===1?2:rank===2?3:4,max=rank===1?5:rank===2?7:8
  const target=Math.round(min+(max-min)*(clampDifficulty(difficulty)-1)/99)
  return {min:Math.max(min,target-1),max:Math.min(max,target+1),target}
}
export function towerGenerate(seed:number,rank:number,difficulty:number):TowerRound{
  if(!Number.isInteger(rank)||rank<1||rank>5)throw Error('Invalid tower rank')
  const d=clampDifficulty(difficulty),capacity=rank<3?[3,2,1]:[4,3,2],balls=towerBalls.slice(0,rank<3?3:4)
  const states=towerStates(capacity,balls),length=towerLength(rank,d)
  let rng=seed
  function draw(n:number){const v=next(rng);rng=v.nextState;return Math.floor(v.value*n)}
  function shuffle<T>(values:readonly T[]):T[]{const out=[...values];for(let i=out.length-1;i>0;i--){const j=draw(i+1),v=out[i]!;out[i]=out[j]!;out[j]=v}return out}
  const modes:TowerMode[]=rank===5?shuffle(['memory','memory','memory','mental','mental','mental'] as const):Array<TowerMode>(TOWER_TASKS).fill(rank===4?'memory':'normal')
  const tasks:TowerTask[]=[]
  for(const mode of modes){
    const requested=length.min+draw(length.max-length.min+1)
    let pair:{start:TowerState;goal:TowerState;optimal:number}|undefined
    const starts=shuffle(states),previous=tasks.at(-1)
    for(const start of starts){
      const distances=towerDistances(start,capacity)
      const goals=states.filter(goal=>distances.get(towerKey(goal))===requested&&
        !(previous&&towerKey(start)===towerKey(previous.start)&&towerKey(goal)===towerKey(previous.goal)))
      if(goals.length){pair={start,goal:goals[draw(goals.length)]!,optimal:requested};break}
    }
    if(!pair)throw Error('No tower puzzle for difficulty')
    const options=mode==='mental'?shuffle([pair.optimal,...shuffle(Array.from({length:10},(_,i)=>i+1).filter(n=>n!==pair!.optimal)).slice(0,3)]):[]
    tasks.push({...pair,mode,options})
  }
  return {rank,difficulty:d,capacity,tasks}
}
