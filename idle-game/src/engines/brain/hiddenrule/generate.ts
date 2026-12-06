import { next } from '../../../core'
import { clampDifficulty } from '../staircase'
import { generateCardFaces,shapes,colors,allPatterns,allCounts,type ProceduralFace } from '../card-faces'
import { hiddenRules,HIDDEN_TURNS,matchingReference,type HiddenRule,type HiddenRound,type HiddenPlan } from './types'
export function hiddenGenerate(seed:number,rank:number,difficulty:number):HiddenRound {
  if(!Number.isInteger(rank)||rank<1||rank>5)throw Error('Invalid hidden-rule rank')
  const d=clampDifficulty(difficulty),t=(d-1)/99,threshold=Math.round(8-4*t)
  const rules:HiddenRule[]=hiddenRules.slice(0,rank===1?3:4)
  let rng=seed
  function draw(n:number){const v=next(rng);rng=v.nextState;return Math.floor(v.value*n)}
  function pick<T>(a:readonly T[]):T{if(!a.length)throw Error('Empty hidden-rule pool');return a[draw(a.length)]!}
  function shuffle<T>(a:readonly T[]):T[]{
    const out=[...a]
    for(let i=out.length-1;i>0;i--){const j=draw(i+1),v=out[i]!;out[i]=out[j]!;out[j]=v}
    return out
  }
  const size=rank===5?5:4
  const forms=shuffle(shapes).slice(0,size),hues=shuffle(colors).slice(0,size)
  const textures=shuffle(allPatterns).slice(0,size),counts=shuffle(allCounts.slice(0,size))
  const references:ProceduralFace[]=Array.from({length:size},(_,i)=>({shape:forms[i]!,color:hues[i]!,pattern:textures[i]!,count:counts[i]!}))
  // Restrict every feature to the reference domains, even the inactive pattern at rank 1.
  const candidates=generateCardFaces(forms,hues,textures,counts).map(face=>{
    const matches=hiddenRules.map(rule=>matchingReference(references,face,rule))
    const distinct=new Set(matches.slice(0,rules.length)).size
    return {face,matches,distinct}
  })
  const pools=Array.from({length:rules.length},(_,i)=>candidates.filter(c=>c.distinct===i+1))
  const plans:HiddenPlan[]=[]
  let cycle=shuffle(rules)
  for(let stage=0;stage<=Math.floor((HIDDEN_TURNS-1)/4);stage++){
    const previous=plans.at(-1)?.rule
    let rule:HiddenRule
    if(rank>=3)rule=pick(rules.filter(r=>r!==previous))
    else{
      if(!cycle.length){cycle=shuffle(rules);if(cycle[0]===previous)cycle.push(cycle.shift()!)}
      rule=cycle.shift()!
    }
    const probes=previous?candidates.filter(c=>c.matches[hiddenRules.indexOf(previous)]!==c.matches[hiddenRules.indexOf(rule)]):candidates
    // Low d: mostly all active features point to one reference. High d: more
    // competing reference indices, but the current rule always has one answer.
    const flags=shuffle(Array.from({length:HIDDEN_TURNS},(_,i)=>i<Math.round(HIDDEN_TURNS*(.2+.65*t))))
    const cards=flags.map(flag=>{
      const degree=flag?2+Math.min(rules.length-2,Math.floor(t*(rules.length-1))):1
      return pick(pools[degree-1]!).face
    })
    const k=rank>=3?Math.max(4,Math.min(8,threshold+draw(3)-1)):threshold
    plans.push({rule,threshold:k,cards,probes:Array.from({length:HIDDEN_TURNS},()=>pick(probes).face)})
  }
  return {rank,difficulty:d,references,rules,plans,threshold,limitMs:Math.round(6000-3500*t),
    feedback:shuffle(Array.from({length:HIDDEN_TURNS},(_,i)=>rank<4||i>=Math.round(HIDDEN_TURNS*.3)))}
}
