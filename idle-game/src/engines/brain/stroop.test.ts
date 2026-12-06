import { expect,it } from 'vitest'
import { stroopEngine,staircase,type StroopEvent,type DifficultyBand } from '../index'
it('generates deterministic 24 stimuli and scales mismatch, timeout and target RT',()=>{
  const low=stroopEngine.generate(42,1,1),high=stroopEngine.generate(42,1,100)
  expect(low).toEqual(stroopEngine.generate(42,1,1))
  expect(low.stimuli).toHaveLength(24)
  expect(low.stimuli.filter(s=>s.word!==s.ink)).toHaveLength(7)
  expect(high.stimuli.filter(s=>s.word!==s.ink)).toHaveLength(22)
  expect([low.limitMs,high.limitMs,low.targetRT,high.targetRT]).toEqual([3000,1000,1094,500])
})
const round=stroopEngine.generate(42,1,10)
function events(rt:number,button?:'red'):StroopEvent[]{
  return round.stimuli.flatMap((s,index)=>[{type:'stimulus' as const,index,atMs:index*4000},{type:'answer' as const,index,atMs:index*4000+rt,color:button??s.ink}])
}
it('q zero with no responses and q one with fast correct responses',()=>{
  expect(stroopEngine.result(round,[])).toMatchObject({q:0,passedAntiAfk:false,stats:{accuracy:0,medianRT:null}})
  expect(stroopEngine.result(round,events(200))).toMatchObject({q:1,passedAntiAfk:true,stats:{accuracy:1,medianRT:200}})
})
it('slow correct responses use median RT, expired answers ignored',()=>{
  expect(stroopEngine.result(round,events(2000)).q).toBeCloseTo(round.targetRT/2000)
  expect(stroopEngine.result(round,events(round.limitMs+1)).q).toBe(0)
})
it('anti-AFK rejects one button and fewer than 70% answered',()=>{
  expect(stroopEngine.result(round,events(200,'red')).passedAntiAfk).toBe(false)
  expect(stroopEngine.result(round,events(200).slice(0,32)).passedAntiAfk).toBe(false)
  expect(stroopEngine.result(round,events(200).slice(0,34)).passedAntiAfk).toBe(true)
})
it('ignores duplicate and out-of-window responses',()=>{
  const input=events(100)
  input.splice(2,0,{type:'answer',index:0,atMs:101,color:'red'})
  expect(stroopEngine.result(round,input).stats.answered).toBe(24)
})
it.each([[.92,null,55],[.85,null,50],[.85,'good',53],[.919,'excellent',50],[.65,null,50],[.50,null,47],[.499,null,45]] as [number,DifficultyBand|null,number][])('staircase q=%s history=%s',(q,lastBand,expected)=>{
  expect(staircase(50,q,{lastBand})).toBe(expected)
})
it('clamps and ignores interrupted rounds',()=>{
  expect(staircase(98,1,{lastBand:null})).toBe(100)
  expect(staircase(2,0,{lastBand:null})).toBe(1)
  expect(staircase(50,1,{lastBand:'good',interrupted:true})).toBe(50)
})
