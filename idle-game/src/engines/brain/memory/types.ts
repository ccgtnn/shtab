import type { BrainRound } from '../contracts'
export const shapes=['circle','square','triangle','diamond','star','hexagon','cross','drop'] as const
export const patterns=['solid','outline','stripe','dots'] as const
export const colors=['blue','orange','teal','pink','yellow','purple'] as const
export interface CardFace { shape:typeof shapes[number]; color:typeof colors[number]; pattern:typeof patterns[number]; count:1|2|3 }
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
