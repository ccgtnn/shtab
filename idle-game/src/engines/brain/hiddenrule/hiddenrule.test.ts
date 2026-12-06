import { expect,it } from 'vitest'
import { hiddenGenerate,hiddenResult,projectHiddenRule,matchingReferences,hiddenRules,type HiddenRound,type HiddenEvent } from '../../index'
function step(r:HiddenRound,events:HiddenEvent[],choice:'right'|'old'|'wrong'|'timeout'|number='right'){
  const p=projectHiddenRule(r,events),atMs=p.index*7000
  const matches=matchingReferences(r.references,p.card!,p.rule)
  const old=p.previousRule?matchingReferences(r.references,p.card!,p.previousRule):[]
  const ref=typeof choice==='number'?choice:choice==='right'?matches[0]!:choice==='old'?old.find(i=>!matches.includes(i))!:choice==='wrong'?r.references.findIndex((_,i)=>!matches.includes(i)):null
  if(ref!==null&&ref<0)throw Error('No wrong choice')
  events.push({type:'stimulus',index:p.index,atMs},{type:'answer',index:p.index,reference:ref,atMs:atMs+(ref===null?r.limitMs:100)})
  return projectHiddenRule(r,events)
}
it('deterministic generation, rank rules, feedback, thresholds and valid references',()=>{
  for(let rank=1;rank<=5;rank++)for(const d of [1,100]){
    const r=hiddenGenerate(42,rank,d)
    expect(r).toEqual(hiddenGenerate(42,rank,d))
    expect(r.rules).toHaveLength(rank===1?3:4)
    expect(r.references).toHaveLength(rank===5?5:4)
    expect(r.limitMs).toBe(d===1?6000:2500)
    expect(r.threshold).toBe(d===1?8:4)
    expect(r.feedback.filter(v=>!v)).toHaveLength(rank>=4?11:0)
    for(const plan of r.plans){
      expect(plan.threshold).toBeGreaterThanOrEqual(4);expect(plan.threshold).toBeLessThanOrEqual(8)
      expect(plan.cards).toHaveLength(36)
      expect(plan.cards.every(c=>matchingReferences(r.references,c,plan.rule).length>0)).toBe(true)
    }
    expect(r.plans.slice(1).every((p,i)=>p.rule!==r.plans[i]!.rule)).toBe(true)
  }
})
it('difficulty raises cross-rule ambiguity',()=>{
  const measure=(r:HiddenRound)=>r.plans.flatMap(p=>p.cards.map(card=>r.rules.some(a=>r.rules.some(b=>a!==b&&matchingReferences(r.references,card,a).some(i=>matchingReferences(r.references,card,b).some(j=>i!==j)))))).filter(Boolean).length
  expect(measure(hiddenGenerate(42,1,100))).toBeGreaterThan(measure(hiddenGenerate(42,1,1)))
})
it('switches silently after exactly K consecutive correct answers; misses reset streak',()=>{
  const r=hiddenGenerate(42,1,100),events:HiddenEvent[]=[]
  step(r,events);step(r,events,'timeout')
  expect(projectHiddenRule(r,events).streak).toBe(0)
  for(let i=0;i<r.threshold-1;i++)expect(step(r,events).stats.shifts).toBe(0)
  const p=step(r,events)
  expect(p.stats.shifts).toBe(1);expect(p.rule).not.toBe(r.plans[0]!.rule);expect(p.streak).toBe(0)
})
it('old-rule probe is exempt; repeated old-rule errors are penalized',()=>{
  const r=hiddenGenerate(42,1,100),events:HiddenEvent[]=[]
  for(let i=0;i<r.threshold;i++)step(r,events)
  const after=step(r,events,'old')
  expect(after.stats).toMatchObject({ruleShiftProbes:1,errors:0,perseverativeErrors:0,accuracy:1})
  expect(hiddenResult(r,events).q).toBe(1)
  // Find a later card for which the previous rule offers a wrong choice.
  while(!projectHiddenRule(r,events).ended){
    const p=projectHiddenRule(r,events),matches=matchingReferences(r.references,p.card!,p.rule)
    if(p.previousRule&&matchingReferences(r.references,p.card!,p.previousRule).some(i=>!matches.includes(i))){step(r,events,'old');break}
    step(r,events,'timeout')
  }
  const s=hiddenResult(r,events)
  expect(s.stats.perseverativeErrors).toBe(1)
  expect(s.q).toBeCloseTo(s.stats.accuracy*(1-.5/s.stats.errors))
})
it('recognizes caught shifts and feedback never affects scoring',()=>{
  const r=hiddenGenerate(42,5,100),events:HiddenEvent[]=[]
  for(let i=0;i<36;i++)step(r,events)
  const result=hiddenResult(r,events)
  expect(result.q).toBe(1);expect(result.passedAntiAfk).toBe(true)
  expect(result.stats.caught).toBe(result.stats.shifts)
  expect(result.stats.medianRT).toBe(100)
  expect(hiddenResult({...r,feedback:r.feedback.map(()=>false)},events)).toEqual(result)
})
it('anti-AFK rejects inactivity, a single reference, and fewer than 70% answers',()=>{
  const r=hiddenGenerate(5,2,10)
  for(const mode of ['timeout',0,'few'] as const){
    const events:HiddenEvent[]=[]
    for(let i=0;i<36;i++)step(r,events,mode==='few'?(i<25?i%4:'timeout'):mode)
    expect(hiddenResult(r,events).passedAntiAfk).toBe(false)
  }
})
it('a timeout immediately after shift is still an error; duplicate taps ignored',()=>{
  const r=hiddenGenerate(42,1,100),events:HiddenEvent[]=[]
  for(let i=0;i<r.threshold;i++)step(r,events)
  step(r,events,'timeout')
  expect(projectHiddenRule(r,events).stats).toMatchObject({errors:1,ruleShiftProbes:0})
  expect(hiddenResult(r,[...events,events.at(-1)!])).toEqual(hiddenResult(r,events))
})

it('all 100 seeds per rank have unique references and exactly one answer for every feature of every card',()=>{
  let checked=0
  for(let seed=0;seed<100;seed++)for(let rank=1;rank<=5;rank++){
    const r=hiddenGenerate(seed,rank,1+seed%100),size=r.references.length
    for(const rule of hiddenRules){
      expect(new Set(r.references.map(ref=>ref[rule])).size).toBe(size)
    }
    expect([...r.references.map(ref=>ref.count)].sort((a,b)=>a-b)).toEqual(Array.from({length:size},(_,i)=>i+1))
    for(const plan of r.plans)for(const card of [...plan.cards,...plan.probes]){
      for(const rule of hiddenRules){
        if(matchingReferences(r.references,card,rule).length!==1)throw Error('Non-unique feature: '+seed+'/'+rank+'/'+rule)
        checked++
      }
    }
  }
  expect(checked).toBe(100*5*9*72*4)
})
it('higher difficulty increases the number of distinct reference indices per ordinary card',()=>{
  const degree=(r:HiddenRound)=>r.plans.flatMap(p=>p.cards.map(card=>new Set(r.rules.map(rule=>matchingReferences(r.references,card,rule)[0])).size)).reduce((a,b)=>a+b,0)
  for(let rank=1;rank<=5;rank++)expect(degree(hiddenGenerate(15,rank,100))).toBeGreaterThan(degree(hiddenGenerate(15,rank,1)))
})
