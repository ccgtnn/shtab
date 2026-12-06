import type { BrainRound } from '../contracts'
import type { ProceduralFace,memoryPatterns,memoryCounts } from '../card-faces'
export { shapes,colors,memoryPatterns as patterns } from '../card-faces'
export type CardFace=ProceduralFace<typeof memoryPatterns[number],typeof memoryCounts[number]>
export interface MemoryCard { id:number; group:number; face:CardFace }
export interface MemoryRound extends BrainRound {
  columns:number; rows:number; cards:MemoryCard[]; groupSize:2|3; limitMs:number; previewMs:number; maxErrors:number|null; swapSeed:number
}
export type MemoryEvent={type:'flip';index:number;atMs:number}|{type:'tick';atMs:number}
export interface SwapEvent { type:'swap'; atMs:number; from:number; to:number; cards:[number,number] }
export interface MemoryStats { found:number; total:number; errors:number; memoryErrors:number; possibleMemoryErrors:number; durationMs:number; turns:number; complete:boolean }
export interface MemoryProjection {
  board:MemoryCard[]; open:number[]; found:number[]; swaps:SwapEvent[]; closeAt:number|null; ended:boolean; stats:MemoryStats
}
export const memoryRankNames=['Классика','Ассоциации','Тройки','Живое поле','Вспышка'] as const
export function similarity(a:CardFace,b:CardFace) {
  return Number(a.shape===b.shape)+Number(a.color===b.color)+Number(a.pattern===b.pattern)+Number(a.count===b.count)
}
export function related(rank:number,a:CardFace,b:CardFace) {
  return rank===2 ? a.shape===b.shape&&a.count===b.count&&a.color!==b.color&&a.pattern!==b.pattern : similarity(a,b)===4
}
