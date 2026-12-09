import { next } from '../../idle-game/src/core'
import type { BrainGameEngine,BrainEvent,BrainRound } from './contracts'
export const FLASH_MS=600,PAUSE_MS=250,IDLE_MS=20000,ATTEMPTS=6,MIN_DISTANCE=.18
const settings=[{count:9,min:3,max:5},{count:9,min:4,max:6},{count:12,min:4,max:6},{count:12,min:5,max:7},{count:16,min:6,max:8}] as const
export interface Beacon {x:number;y:number}
export interface NavigatorPlan {sequence:number[];reverse:boolean;falseBeacon:number|null;falseAt:number}
export interface NavigatorRound extends BrainRound {beacons:Beacon[];plans:NavigatorPlan[];minLength:number;maxLength:number;startLength:number}
export interface NavigatorEvent extends BrainEvent {type:'start'|'ready'|'tap'|'timeout';attempt:number;beacon?:number}
export interface AttemptResult {length:number;correct:number;timedOut:boolean;reverse:boolean}
export interface NavigatorStats {attempts:AttemptResult[];nextLength:number;bestRoute:number}
export function navigatorGenerate(seed:number,rank:number,difficulty:number):NavigatorRound {
 if(!Number.isInteger(rank)||rank<1||rank>5||!Number.isFinite(difficulty))throw Error('Invalid Navigator settings')
 const d=Math.max(1,Math.min(100,Math.round(difficulty))),config=settings[rank-1]!
 let rng=seed>>>0
 const draw=()=>{const value=next(rng);rng=value.nextState;return value.value}
 function shuffle<T>(values:T[]):T[]{
  for(let i=values.length-1;i>0;i--){const j=Math.floor(draw()*(i+1));[values[i],values[j]]=[values[j]!,values[i]!]}
  return values
 }
 // Jittered cells guarantee separation and leave half that distance at the edges.
 const side=Math.ceil(Math.sqrt(config.count)),spacing=1/side,jitter=(spacing-MIN_DISTANCE)/2
 const cells=Array.from({length:side*side},(_,i)=>({x:(i%side+.5)*spacing+(draw()*2-1)*jitter,y:(Math.floor(i/side)+.5)*spacing+(draw()*2-1)*jitter}))
 const beacons=shuffle(cells).slice(0,config.count)
 const plans=Array.from({length:ATTEMPTS},(_,attempt)=>{
  const ids=shuffle(Array.from({length:config.count},(_,i)=>i))
  return {sequence:ids.slice(0,config.max),reverse:rank===3||rank===5?(attempt+1)%2===0:rank===4?(attempt+1)%3===0:false,falseBeacon:rank>=4?ids[config.max]!:null,falseAt:Math.floor(draw()*(config.max+1))}
 })
 return {rank,difficulty:d,beacons,plans,minLength:config.min,maxLength:config.max,startLength:config.min+Math.round((d-1)/99)}
}
export function navigatorAttempt(round:NavigatorRound,index:number,length:number){
 const plan=round.plans[index]!
 const sequence=plan.sequence.slice(0,length)
 const flashes=sequence.map(beacon=>({beacon,false:false}))
 if(plan.falseBeacon!==null)flashes.splice(Math.min(plan.falseAt,length),0,{beacon:plan.falseBeacon,false:true})
 return {sequence,expected:plan.reverse?[...sequence].reverse():sequence,flashes,reverse:plan.reverse,inputDelay:flashes.length*(FLASH_MS+PAUSE_MS)}
}
export function navigatorResult(round:NavigatorRound,events:readonly NavigatorEvent[]){
 const attempts:AttemptResult[]=[]
 let length=round.startLength,current:{expected:number[];inputAt:number;lastTap:number;correct:number;reverse:boolean;ready:boolean}|null=null,last=-1
 function finish(timedOut:boolean){
  if(!current)return
  const correct=current.correct
  attempts.push({length,correct,timedOut,reverse:current.reverse})
  length=Math.max(round.minLength,Math.min(round.maxLength,length+(correct===length&&!timedOut?1:-1)))
  current=null
 }
 for(const event of events){
  if(!Number.isSafeInteger(event.atMs)||event.atMs<0||event.atMs<last)continue
  last=event.atMs
  if(attempts.length>=ATTEMPTS||event.attempt!==attempts.length)continue
  if(event.type==='start'){
   if(current)continue
   const plan=navigatorAttempt(round,attempts.length,length),inputAt=event.atMs+plan.inputDelay
   current={expected:plan.expected,inputAt,lastTap:inputAt,correct:0,reverse:plan.reverse,ready:false}
   continue
  }
  if(!current||event.atMs<current.inputAt)continue
  if(event.type==='ready'&&!current.ready){current.ready=true;current.lastTap=event.atMs;continue}
  if(!current.ready)continue
  if(event.atMs-current.lastTap>=IDLE_MS){finish(true);continue}
  if(event.type!=='tap'||!Number.isInteger(event.beacon)||event.beacon!<0||event.beacon!>=round.beacons.length)continue
  if(event.beacon!==current.expected[current.correct]){finish(false);continue}
  current.correct++;current.lastTap=event.atMs
  if(current.correct===length)finish(false)
 }
 const stats:NavigatorStats={attempts,nextLength:length,bestRoute:Math.max(0,...attempts.map(attempt=>attempt.correct))}
 return {q:attempts.reduce((sum,attempt)=>sum+attempt.correct/attempt.length,0)/ATTEMPTS,passedAntiAfk:attempts.length===ATTEMPTS&&attempts.every(attempt=>!attempt.timedOut),stats}
}
export const navigatorEngine:BrainGameEngine<NavigatorRound,NavigatorEvent,NavigatorStats>={generate:navigatorGenerate,result:navigatorResult}
