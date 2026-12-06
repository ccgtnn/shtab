import type { BrainGameEngine } from '../contracts'
import { hiddenGenerate } from './generate'
import { HIDDEN_TURNS,matchingReferences,type HiddenRound,type HiddenEvent,type HiddenProjection,type HiddenStats } from './types'
export function projectHiddenRule(round:HiddenRound,events:readonly HiddenEvent[]):HiddenProjection{
  let stage=0,streak=0,index=0,onset:number|null=null,last=-Infinity,probe=false,awaitCatch=false,feedback:boolean|null=null
  let correct=0,errors=0,perseverativeErrors=0,ruleShiftProbes=0,answered=0,caught=0
  const taps=new Set<number>(),reactions:number[]=[]
  const plan=()=>round.plans[stage]!
  const face=()=>probe?plan().probes[index]!:plan().cards[index]!
  for(const event of events){
    if(index>=HIDDEN_TURNS||!Number.isFinite(event.atMs)||event.atMs<0||event.atMs<last||event.index!==index)continue
    if(event.type==='stimulus'){
      if(onset!==null)continue
      onset=event.atMs;last=event.atMs;feedback=null
      continue
    }
    if(onset===null)continue
    const rt=event.atMs-onset
    if(event.reference===null&&rt<round.limitMs)continue
    if(event.reference!==null&&(!Number.isInteger(event.reference)||!round.references[event.reference]))continue
    const selected=rt<round.limitMs?event.reference:null
    if(selected!==null){answered++;taps.add(selected);reactions.push(rt)}
    const current=plan(),card=face(),old=round.plans[stage-1]?.rule
    const hit=selected!==null&&matchingReferences(round.references,card,current.rule).includes(selected)
    const oldHit=!hit&&selected!==null&&old!==undefined&&matchingReferences(round.references,card,old).includes(selected)
    feedback=round.feedback[index]?(hit?true:false):null
    if(hit){
      correct++;streak++
      if(awaitCatch){caught++;awaitCatch=false}
    }else{
      streak=0
      if(probe&&oldHit)ruleShiftProbes++
      else{errors++;if(oldHit)perseverativeErrors++}
    }
    index++;onset=null;last=event.atMs;probe=false
    if(index<HIDDEN_TURNS&&streak>=current.threshold){stage++;streak=0;probe=true;awaitCatch=true}
  }
  const evaluated=correct+errors
  const sorted=reactions.sort((a,b)=>a-b),mid=Math.floor(sorted.length/2)
  const medianRT=sorted.length?(sorted.length%2?sorted[mid]!:(sorted[mid-1]!+sorted[mid]!)/2):null
  const stats:HiddenStats={completed:index,answered,correct,evaluated,errors,accuracy:correct/Math.max(1,evaluated),
    ruleShiftProbes,perseverativeErrors,shifts:stage,caught,medianRT}
  return {index,card:index<HIDDEN_TURNS?face():null,rule:plan().rule,previousRule:round.plans[stage-1]?.rule??null,
    threshold:plan().threshold,streak,feedback,ended:index===HIDDEN_TURNS,stats,
    passedAntiAfk:index===HIDDEN_TURNS&&answered>=Math.ceil(HIDDEN_TURNS*.7)&&taps.size>1}
}
export function hiddenResult(round:HiddenRound,events:readonly HiddenEvent[]){
  const {stats,passedAntiAfk}=projectHiddenRule(round,events)
  const penalty=stats.perseverativeErrors/Math.max(1,stats.errors)
  return {q:Math.max(0,Math.min(1,stats.accuracy*(1-.5*penalty))),passedAntiAfk,stats}
}
export const hiddenEngine:BrainGameEngine<HiddenRound,HiddenEvent,HiddenStats>={generate:hiddenGenerate,result:hiddenResult}
