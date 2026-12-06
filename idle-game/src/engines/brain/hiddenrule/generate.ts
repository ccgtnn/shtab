import { next } from '../../../core'
import { clampDifficulty } from '../staircase'
import { cardFaces } from '../memory/generate'
import { shapes,colors,patterns,type CardFace } from '../memory/types'
import { hiddenRules,HIDDEN_TURNS,matchingReferences,type HiddenRule,type HiddenRound,type HiddenPlan } from './types'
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
  const forms=shuffle(shapes),hues=shuffle(colors),textures=shuffle(patterns),counts=shuffle([1,2,3] as const)
  const references:CardFace[]=Array.from({length:rank===5?5:4},(_,i)=>({shape:forms[i]!,color:hues[i]!,pattern:textures[i%4]!,count:counts[i%3]!}))
  const candidates=cardFaces.map(face=>{
    const matches=Object.fromEntries(rules.map(rule=>[rule,matchingReferences(references,face,rule)])) as Partial<Record<HiddenRule,number[]>>
    // Ambiguity across different rules, rather than duplicate matches of one rule.
    const ambiguous=rules.some(a=>rules.some(b=>a!==b&&matches[a]!.some(i=>matches[b]!.some(j=>i!==j))))
    return {face,matches,ambiguous}
  })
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
    const eligible=candidates.filter(c=>c.matches[rule]!.length>0)
    const simple=eligible.filter(c=>!c.ambiguous),ambiguous=eligible.filter(c=>c.ambiguous)
    const probes=previous?eligible.filter(c=>c.matches[previous]!.length>0&&c.matches[previous]!.every(i=>!c.matches[rule]!.includes(i))):eligible
    // Exact number of ambiguous ordinary cards per plan, if both pools exist.
    const flags=shuffle(Array.from({length:HIDDEN_TURNS},(_,i)=>i<Math.round(HIDDEN_TURNS*(.2+.65*t))))
    const cards=flags.map(flag=>pick((flag?ambiguous:simple).length?(flag?ambiguous:simple):eligible).face)
    const k=rank>=3?Math.max(4,Math.min(8,threshold+draw(3)-1)):threshold
    plans.push({rule,threshold:k,cards,probes:Array.from({length:HIDDEN_TURNS},()=>pick(probes).face)})
  }
  return {rank,difficulty:d,references,rules,plans,threshold,limitMs:Math.round(6000-3500*t),
    feedback:shuffle(Array.from({length:HIDDEN_TURNS},(_,i)=>rank<4||i>=Math.round(HIDDEN_TURNS*.3)))}
}
