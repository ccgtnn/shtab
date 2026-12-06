import { next } from '../../core'
import type { BrainGameEngine } from './contracts'
import { clampDifficulty } from './staircase'
export const stroopColors = ['red','blue','green','yellow','orange','purple'] as const
export type StroopColor = typeof stroopColors[number]
export type StroopRule='ink'|'word'
export interface Stimulus { word:StroopColor; ink:StroopColor; rule?:StroopRule; position?:number }
export interface StroopRound { rank:number; difficulty:number; stimuli:Stimulus[]; limitMs:number; targetRT:number; countOptions?:number[] }
export type StroopEvent = { type:'stimulus';index:number;atMs:number } | { type:'answer';index:number;atMs:number;color:StroopColor } | {type:'count';value:number;atMs:number}
export interface StroopStats { answered:number; correct:number; total:number; accuracy:number; medianRT:number|null; redCount?:number; countAnswer?:number|null }
export const stroopRankNames=['Классика','Шесть цветов','Смена правила','Внимание','Двойная задача'] as const
export const stroopPalette=(rank:number):readonly StroopColor[]=>rank===1?stroopColors.slice(0,4):stroopColors
export const stroopCorrect=(s:Stimulus)=>s.rule==='word'?s.word:s.ink
export const stroopDisplayMs=(round:StroopRound)=>round.rank>=4&&round.difficulty>=50
  ?Math.min(round.limitMs,Math.round(1200-800*(round.difficulty-50)/50)):round.limitMs
export const stroopRedCount=(round:StroopRound)=>round.stimuli.filter(s=>s.word==='red').length

export function stroopGenerate(seed:number,rank:number,difficulty:number):StroopRound {
  if(!Number.isInteger(rank)||rank<1||rank>5)throw Error('Invalid Stroop rank')
  const d=clampDifficulty(difficulty),t=(d-1)/99,count=24,palette=stroopPalette(rank)
  let rng=seed
  const draw=(n:number)=>{const value=next(rng);rng=value.nextState;return Math.floor(value.value*n)}
  function shuffle<T>(values:T[]):T[]{
    for(let j=values.length-1;j>0;j--){const k=draw(j+1),v=values[j]!;values[j]=values[k]!;values[k]=v}
    return values
  }
  const mismatch=Math.round(count*(rank===1?.3+.6*t:.5+.4*t))
  const flags=shuffle(Array.from({length:count},(_,index)=>index<mismatch))
  const rules:StroopRule[]=[]
  if(rank>=3){
    let words=Math.round(count*(.2+.3*t)),inks=count-words
    for(let i=0;i<count;i++){
      const previous=rules.at(-1)
      const change=draw(10000)<Math.round((.25+.6*t)*10000)
      let rule:StroopRule=previous?(change?(previous==='ink'?'word':'ink'):previous):(draw(count)<words?'word':'ink')
      if(!words)rule='ink'
      if(!inks)rule='word'
      rules.push(rule)
      if(rule==='word')words--;else inks--
    }
  }
  const stimuli:Stimulus[]=[]
  for(const [index,different] of flags.entries()){
    let word=palette[draw(palette.length)]!
    const options=different?palette.filter(c=>c!==word):[word]
    let ink=options[draw(options.length)]!
    const rule=rules[index],position=rank>=4?draw(9):undefined
    const previous=stimuli.at(-1)
    // Preserve rank 1's original RNG draws and mismatch quota; only repair adjacent duplicates.
    if(previous?.word===word&&previous.ink===ink&&previous.rule===rule&&previous.position===position){
      word=palette[(palette.indexOf(word)+1)%palette.length]!
      if(different){if(ink===word)ink=palette[(palette.indexOf(word)+1)%palette.length]!}
      else ink=word
    }
    stimuli.push({word,ink,...(rule?{rule}:{}),...(position===undefined?{}:{position})})
  }
  const round:StroopRound={rank,difficulty:d,stimuli,limitMs:Math.round(3000-2000*t),targetRT:Math.max(500,1100-6*d)}
  if(rank===5){
    const correct=stroopRedCount(round),near=Array.from({length:count+1},(_,i)=>i).filter(n=>n!==correct&&Math.abs(n-correct)<=3)
    round.countOptions=shuffle([correct,...shuffle(near).slice(0,3)])
  }
  return round
}
export function stroopResult(round:StroopRound,events:readonly StroopEvent[]){
  const answered=new Set<number>(), buttons=new Set<StroopColor>(), correctTimes:number[]=[]
  const palette=stroopPalette(round.rank)
  let current=-1, onset=0, previous=-Infinity,countAnswer:number|null=null
  for(const event of events){
    if(!Number.isFinite(event.atMs)||event.atMs<0||event.atMs<previous)continue
    previous=event.atMs
    if(event.type==='stimulus'){
      if(event.index!==current+1||event.index>=round.stimuli.length)continue
      current=event.index;onset=event.atMs
      continue
    }
    if(event.type==='count'){
      if(round.rank===5&&countAnswer===null&&current===round.stimuli.length-1&&
        (answered.has(current)||event.atMs-onset>=round.limitMs)&&round.countOptions?.includes(event.value))countAnswer=event.value
      continue
    }
    if(countAnswer!==null||current<0||event.index!==current||answered.has(current)||!palette.includes(event.color))continue
    const rt=event.atMs-onset
    if(rt<0||rt>round.limitMs)continue
    answered.add(current);buttons.add(event.color)
    if(event.color===stroopCorrect(round.stimuli[current]!))correctTimes.push(rt)
  }
  correctTimes.sort((a,b)=>a-b)
  const n=correctTimes.length, middle=Math.floor(n/2)
  const medianRT=n===0?null:n%2?correctTimes[middle]!:(correctTimes[middle-1]!+correctTimes[middle]!)/2
  const total=round.stimuli.length, accuracy=total?n/total:0
  const base=medianRT===null?0:accuracy*Math.min(1,round.targetRT/medianRT)
  const redCount=stroopRedCount(round),q=round.rank===5?Math.min(1,base*(countAnswer===redCount?1.05:.8)):base
  const stats:StroopStats={answered:answered.size,correct:n,total,accuracy,medianRT,...(round.rank===5?{redCount,countAnswer}:{})}
  return {q,passedAntiAfk:total>0&&answered.size>=Math.ceil(total*.7)&&buttons.size>1&&(round.rank!==5||countAnswer!==null),stats}
}
export const stroopEngine:BrainGameEngine<StroopRound,StroopEvent,StroopStats>={generate:stroopGenerate,result:stroopResult}
