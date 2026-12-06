import { next } from '../../core'
import type { BrainGameEngine } from './contracts'
import { clampDifficulty } from './staircase'
export const stroopColors = ['red','blue','green','yellow'] as const
export type StroopColor = typeof stroopColors[number]
export interface Stimulus { word: StroopColor; ink: StroopColor }
export interface StroopRound { rank: number; difficulty: number; stimuli: Stimulus[]; limitMs: number; targetRT: number }
export type StroopEvent = { type:'stimulus'; index:number; atMs:number } | { type:'answer'; index:number; atMs:number; color:StroopColor }
export interface StroopStats { answered: number; correct: number; total: number; accuracy: number; medianRT: number | null }
export function stroopGenerate(seed:number, rank:number, difficulty:number):StroopRound {
  if(rank!==1)throw Error('Stroop supports rank 1 only')
  const d=clampDifficulty(difficulty), count=24
  let rng=seed
  const draw=(n:number)=>{const value=next(rng);rng=value.nextState;return Math.floor(value.value*n)}
  const mismatch=Math.round(count*(.3+.6*(d-1)/99))
  const flags=Array.from({length:count},(_,index)=>index<mismatch)
  for(let j=count-1;j>0;j--){const k=draw(j+1),v=flags[j]!;flags[j]=flags[k]!;flags[k]=v}
  const stimuli=flags.map(different=>{
    const word=stroopColors[draw(stroopColors.length)]!
    const options=different?stroopColors.filter(c=>c!==word):[word]
    return {word,ink:options[draw(options.length)]!}
  })
  return {rank,difficulty:d,stimuli,limitMs:Math.round(3000-2000*(d-1)/99),targetRT:Math.max(500,1100-6*d)}
}
export function stroopResult(round:StroopRound,events:readonly StroopEvent[]){
  const answered=new Set<number>(), buttons=new Set<StroopColor>(), correctTimes:number[]=[]
  let current=-1, onset=0, previous=-Infinity
  for(const event of events){
    if(!Number.isFinite(event.atMs)||event.atMs<0||event.atMs<previous)continue
    previous=event.atMs
    if(event.type==='stimulus'){
      if(event.index!==current+1||event.index>=round.stimuli.length)continue
      current=event.index;onset=event.atMs
      continue
    }
    if(current<0||event.index!==current||answered.has(current)||!stroopColors.includes(event.color))continue
    const rt=event.atMs-onset
    if(rt<0||rt>round.limitMs)continue
    answered.add(current);buttons.add(event.color)
    if(event.color===round.stimuli[current]!.ink)correctTimes.push(rt)
  }
  correctTimes.sort((a,b)=>a-b)
  const n=correctTimes.length, middle=Math.floor(n/2)
  const medianRT=n===0?null:n%2?correctTimes[middle]!:(correctTimes[middle-1]!+correctTimes[middle]!)/2
  const total=round.stimuli.length, accuracy=total?n/total:0
  const q=medianRT===null?0:accuracy*Math.min(1,round.targetRT/medianRT)
  const stats:StroopStats={answered:answered.size,correct:n,total,accuracy,medianRT}
  return {q,passedAntiAfk:total>0&&answered.size>=Math.ceil(total*.7)&&buttons.size>1,stats}
}
export const stroopEngine:BrainGameEngine<StroopRound,StroopEvent,StroopStats>={generate:stroopGenerate,result:stroopResult}
