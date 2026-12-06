import {expect,it} from 'vitest'
import {stroopEngine,stroopPalette,stroopCorrect,stroopDisplayMs,stroopRedCount,type StroopRound,type StroopEvent} from '../index'
function input(r:StroopRound,rt=200,correct=true):StroopEvent[]{
  return r.stimuli.flatMap((s,index)=>[{type:'stimulus' as const,index,atMs:index*4000},{type:'answer' as const,index,atMs:index*4000+rt,color:correct?stroopCorrect(s):s.ink}])
}
it('deterministic palettes, exact mismatch and dashed quotas, no adjacent duplicate probes',()=>{
  for(let rank=1;rank<=5;rank++)for(const d of [1,50,100])for(let seed=0;seed<20;seed++){
    const r=stroopEngine.generate(seed,rank,d),t=(d-1)/99
    expect(r).toEqual(stroopEngine.generate(seed,rank,d))
    expect(stroopPalette(rank)).toHaveLength(rank===1?4:6)
    expect(r.stimuli).toHaveLength(24)
    expect(r.stimuli.filter(s=>s.word!==s.ink)).toHaveLength(Math.round(24*(rank===1?.3+.6*t:.5+.4*t)))
    expect(r.stimuli.filter(s=>s.rule==='word')).toHaveLength(rank>=3?Math.round(24*(.2+.3*t)):0)
    for(const [i,s] of r.stimuli.entries()){
      expect(stroopPalette(rank)).toContain(s.word);expect(stroopPalette(rank)).toContain(s.ink)
      if(i)expect(s).not.toEqual(r.stimuli[i-1])
      if(rank>=4){expect(s.position).toBeGreaterThanOrEqual(0);expect(s.position).toBeLessThan(9)}
      else expect(s.position).toBeUndefined()
    }
    if(rank===5){expect(new Set(r.countOptions).size).toBe(4);expect(r.countOptions).toContain(stroopRedCount(r))}
  }
})
it('higher d increases rule switching frequency across seeds',()=>{
  function switches(d:number){let total=0;for(let seed=1;seed<=100;seed++){const s=stroopEngine.generate(seed,3,d).stimuli;total+=s.filter((x,i)=>i>0&&x.rule!==s[i-1]!.rule).length}return total}
  expect(switches(100)).toBeGreaterThan(switches(50))
  expect(switches(50)).toBeGreaterThan(switches(1))
})
it('solid uses ink, dashed uses word, and six-color answers are accepted',()=>{
  const r=stroopEngine.generate(42,3,100)
  expect(stroopCorrect({word:'red',ink:'purple',rule:'word'})).toBe('red')
  expect(stroopCorrect({word:'red',ink:'orange',rule:'ink'})).toBe('orange')
  expect(stroopEngine.result(r,input(r)).q).toBe(1)
  expect(stroopEngine.result(r,input(r,200,false)).stats.correct).toBe(24-r.stimuli.filter(s=>s.rule==='word'&&s.word!==s.ink).length)
})
it('rank four display expires independently of the response deadline',()=>{
  expect(stroopDisplayMs(stroopEngine.generate(42,4,49))).toBe(stroopEngine.generate(42,4,49).limitMs)
  expect(stroopDisplayMs(stroopEngine.generate(42,4,50))).toBe(1200)
  const r=stroopEngine.generate(42,4,100)
  expect(stroopDisplayMs(r)).toBe(400)
  expect(stroopEngine.result(r,input(r,600)).stats.correct).toBe(24)
  expect(stroopEngine.result(r,input(r,1001)).stats.correct).toBe(0)
})
it('rank five counts red words, not ink; applies both multipliers and caps q',()=>{
  const r=stroopEngine.generate(42,5,100),count=stroopRedCount(r)
  expect(count).toBe(r.stimuli.filter(s=>s.word==='red').length)
  const events=input(r,625),atMs=24*4000
  const wrong=r.countOptions!.find(n=>n!==count)!
  const correct=stroopEngine.result(r,[...events,{type:'count',value:count,atMs}])
  expect(correct.q).toBeCloseTo(.84)
  expect(correct).toMatchObject({passedAntiAfk:true,stats:{redCount:count,countAnswer:count}})
  expect(stroopEngine.result(r,[...events,{type:'count',value:wrong,atMs}]).q).toBeCloseTo(.64)
  expect(stroopEngine.result(r,[...input(r),{type:'count',value:count,atMs}]).q).toBe(1)
  expect(stroopEngine.result(r,events).passedAntiAfk).toBe(false)
  expect(stroopEngine.result(r,[...events,{type:'count',value:wrong,atMs},{type:'count',value:count,atMs:atMs+1}]).stats.countAnswer).toBe(wrong)
})
