export type TowerBall='red'|'blue'|'yellow'|'green'
export type TowerState=readonly (readonly TowerBall[])[]
export type TowerCapacity=readonly number[]
export const towerBalls=['red','blue','yellow','green'] as const
export const towerKey=(state:TowerState)=>state.map(peg=>peg.join(',')).join('|')
export function towerMove(state:TowerState,capacity:TowerCapacity,from:number,to:number):TowerState|null{
  if(!Number.isInteger(from)||!Number.isInteger(to)||from===to)return null
  const source=state[from],target=state[to],limit=capacity[to]
  if(!source?.length||!target||limit===undefined||target.length>=limit)return null
  const ball=source[source.length-1]!
  return state.map((peg,index)=>index===from?peg.slice(0,-1):index===to?[...peg,ball]:[...peg])
}
export function towerStates(capacity:TowerCapacity,balls:readonly TowerBall[]):TowerState[]{
  const states:TowerState[]=[]
  function distribute(remaining:readonly TowerBall[],pegs:TowerBall[][]){
    if(pegs.length===capacity.length){if(!remaining.length)states.push(pegs);return}
    const limit=Math.min(capacity[pegs.length]!,remaining.length)
    for(let n=0;n<=limit;n++)distribute(remaining.slice(n),[...pegs,remaining.slice(0,n)])
  }
  function permute(prefix:TowerBall[],remaining:readonly TowerBall[]){
    if(!remaining.length){distribute(prefix,[]);return}
    remaining.forEach((ball,i)=>permute([...prefix,ball],remaining.filter((_,j)=>i!==j)))
  }
  permute([],balls)
  return states
}
export function towerDistances(start:TowerState,capacity:TowerCapacity):Map<string,number>{
  const distances=new Map([[towerKey(start),0]]),queue:TowerState[]=[start]
  for(let i=0;i<queue.length;i++){
    const current=queue[i]!,d=distances.get(towerKey(current))!
    for(let from=0;from<capacity.length;from++)for(let to=0;to<capacity.length;to++){
      const next=towerMove(current,capacity,from,to)
      if(!next)continue
      const key=towerKey(next)
      if(!distances.has(key)){distances.set(key,d+1);queue.push(next)}
    }
  }
  return distances
}
export function towerOptimal(start:TowerState,goal:TowerState,capacity:TowerCapacity):number|null{
  return towerDistances(start,capacity).get(towerKey(goal))??null
}
