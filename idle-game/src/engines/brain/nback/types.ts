import type { BrainRound } from '../contracts'
export const nbackChannels=['position','letter','color'] as const
export type NbackChannel=typeof nbackChannels[number]
export const nbackLetters=['Б','В','Г','Д','К','Л','М','Р'] as const
export const nbackColors=['blue','orange','teal','pink','yellow','purple'] as const
export const nbackRankNames=['Позиция','Dual','Triple','Dual с ловушками','Triple с ловушками'] as const
export interface NbackStimulus { position:number; letter:number; color:number }
export interface NbackRound extends BrainRound {
  n:number; channels:NbackChannel[]; intervalMs:number; showMs:number; stimuli:NbackStimulus[]
}
export type NbackEvent={type:'stimulus';index:number;atMs:number}|{type:'answer';index:number;channel:NbackChannel;atMs:number}
export interface NbackChannelStats { hits:number; misses:number; falseAlarms:number; correctRejections:number; targets:number; nonTargets:number; q:number }
export interface NbackStats { channels:Partial<Record<NbackChannel,NbackChannelStats>> }
export function nbackTarget(r:NbackRound,index:number,channel:NbackChannel):boolean {
  return index>=r.n && r.stimuli[index]?.[channel]===r.stimuli[index-r.n]?.[channel]
}
export function nbackTrap(r:NbackRound,index:number,channel:NbackChannel):boolean {
  if(index<r.n||nbackTarget(r,index,channel))return false
  return [r.n-1,r.n+1].some(lag=>lag>0&&index>=lag&&r.stimuli[index]?.[channel]===r.stimuli[index-lag]?.[channel])
}
