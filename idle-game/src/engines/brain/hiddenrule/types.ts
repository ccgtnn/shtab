import type { BrainRound } from '../contracts'
import type { ProceduralFace } from '../card-faces'
export const hiddenRules=['color','shape','count','pattern'] as const
export type HiddenRule=typeof hiddenRules[number]
export const hiddenRankNames=['Три признака','Четыре признака','Непредсказуемость','Без подсказок','Пять эталонов'] as const
export const HIDDEN_TURNS=36
export interface HiddenPlan { rule:HiddenRule; threshold:number; cards:ProceduralFace[]; probes:ProceduralFace[] }
export interface HiddenRound extends BrainRound {
  references:ProceduralFace[]; rules:HiddenRule[]; plans:HiddenPlan[]; feedback:boolean[]; limitMs:number; threshold:number
}
export type HiddenEvent={type:'stimulus';index:number;atMs:number}|{type:'answer';index:number;reference:number|null;atMs:number}
export interface HiddenStats {
  completed:number; answered:number; correct:number; evaluated:number; errors:number; accuracy:number
  ruleShiftProbes:number; perseverativeErrors:number; shifts:number; caught:number; medianRT:number|null
}
export interface HiddenProjection {
  index:number; card:ProceduralFace|null; rule:HiddenRule; previousRule:HiddenRule|null; threshold:number
  streak:number; feedback:boolean|null; ended:boolean; stats:HiddenStats; passedAntiAfk:boolean
}
export function matchingReferences(references:readonly ProceduralFace[],face:ProceduralFace,rule:HiddenRule){
  return references.flatMap((ref,index)=>ref[rule]===face[rule]?[index]:[])
}
// The generator guarantees unique values for every feature of every reference.
export function matchingReference(references:readonly ProceduralFace[],face:ProceduralFace,rule:HiddenRule):number{
  return references.findIndex(ref=>ref[rule]===face[rule])
}
