import type { BrainGameEngine } from '../contracts'
import { nbackGenerate } from './generate'
import { nbackTarget,type NbackRound,type NbackEvent,type NbackStats,type NbackChannelStats } from './types'
export function nbackResult(round:NbackRound,events:readonly NbackEvent[]){
  const answers=new Map<number,Set<string>>()
  let current=-1,onset=0,last=-Infinity
  for(const event of events){
    if(!Number.isFinite(event.atMs)||event.atMs<0||event.atMs<last)continue
    last=event.atMs
    if(event.type==='stimulus'){
      if(event.index!==current+1||event.index>=round.stimuli.length)continue
      current=event.index;onset=event.atMs
    }else{
      if(current<round.n||event.index!==current||event.atMs-onset>=round.intervalMs||!round.channels.includes(event.channel))continue
      const pressed=answers.get(current)??new Set<string>()
      pressed.add(event.channel);answers.set(current,pressed)
    }
  }
  const stats:NbackStats={channels:{}}
  let total=0,participated=true
  for(const channel of round.channels){
    const counts:NbackChannelStats={hits:0,misses:0,falseAlarms:0,correctRejections:0,targets:0,nonTargets:0,q:0}
    for(let index=round.n;index<round.stimuli.length;index++){
      const target=nbackTarget(round,index,channel),pressed=answers.get(index)?.has(channel)??false
      if(target){counts.targets++;if(pressed)counts.hits++;else counts.misses++}
      else{counts.nonTargets++;if(pressed)counts.falseAlarms++;else counts.correctRejections++}
    }
    counts.q=Math.max(0,Math.min(1,counts.hits/Math.max(1,counts.targets)-counts.falseAlarms/Math.max(1,counts.nonTargets)))
    stats.channels[channel]=counts;total+=counts.q
    participated=participated&&(counts.hits+counts.falseAlarms>0)
  }
  // Omissions are decisions in a go/no-go task, provided the channel was used.
  return {q:total/Math.max(1,round.channels.length),passedAntiAfk:participated&&current===round.stimuli.length-1,stats}
}
export const nbackEngine:BrainGameEngine<NbackRound,NbackEvent,NbackStats>={generate:nbackGenerate,result:nbackResult}
