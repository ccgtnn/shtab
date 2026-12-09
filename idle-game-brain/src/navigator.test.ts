import { expect,it } from 'vitest'
import { navigatorEngine,navigatorAttempt,MIN_DISTANCE,IDLE_MS,type NavigatorRound,type NavigatorEvent } from './logic'
function play(round:NavigatorRound,correct:(attempt:number,length:number)=>number=(_i,length)=>length,idle=-1){
 const events:NavigatorEvent[]=[]
 let at=0
 for(let attempt=0;attempt<6;attempt++){
  const length=navigatorEngine.result(round,events).stats.nextLength,plan=navigatorAttempt(round,attempt,length)
  events.push({type:'start',attempt,atMs:at});at+=plan.inputDelay
  events.push({type:'ready',attempt,atMs:at})
  if(attempt===idle){at+=IDLE_MS;events.push({type:'timeout',attempt,atMs:at})}
  else{
   const count=correct(attempt,length)
   for(let i=0;i<count;i++){at+=100;events.push({type:'tap',attempt,beacon:plan.expected[i]!,atMs:at})}
   if(count<length){at+=100;events.push({type:'tap',attempt,beacon:(plan.expected[count]!+1)%round.beacons.length,atMs:at})}
  }
  at++
 }
 return events
}
it('generates deterministic separated layouts away from the edges across all ranks',()=>{
 for(let rank=1;rank<=5;rank++)for(let seed=0;seed<100;seed++){
  const round=navigatorEngine.generate(seed,rank,40)
  expect(round).toEqual(navigatorEngine.generate(seed,rank,40))
  for(const [i,a] of round.beacons.entries()){
   expect(Math.min(a.x,a.y,1-a.x,1-a.y)).toBeGreaterThanOrEqual(MIN_DISTANCE/2-1e-12)
   for(const b of round.beacons.slice(i+1))expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeGreaterThanOrEqual(MIN_DISTANCE-1e-12)
  }
 }
})
it.each([[1,9,3,5,[]],[2,9,4,6,[]],[3,12,4,6,[2,4,6]],[4,12,5,7,[3,6]],[5,16,6,8,[2,4,6]]] as const)('uses the exact rank %s rules',(rank,count,min,max,reverse)=>{
 const round=navigatorEngine.generate(42,rank,1)
 expect(round.beacons).toHaveLength(count);expect(round.minLength).toBe(min);expect(round.maxLength).toBe(max)
 expect(round.startLength).toBe(min);expect(navigatorEngine.generate(42,rank,100).startLength).toBe(min+1)
 for(let index=0;index<6;index++){
  const plan=navigatorAttempt(round,index,min)
  expect(plan.expected).toEqual(reverse.some(value=>value===index+1)?[...plan.sequence].reverse():plan.sequence)
  expect(new Set(plan.sequence).size).toBe(min)
  expect(plan.flashes.filter(flash=>flash.false)).toHaveLength(rank>=4?1:0)
  for(const falseFlash of plan.flashes.filter(flash=>flash.false))expect(plan.expected).not.toContain(falseFlash.beacon)
  expect(plan.inputDelay).toBe(plan.flashes.length*850)
 }
})
it('adapts length after every success/error and clamps it to the rank limits',()=>{
 const round=navigatorEngine.generate(42,1,1)
 expect(navigatorEngine.result(round,play(round)).stats.attempts.map(row=>row.length)).toEqual([3,4,5,5,5,5])
 const failing=navigatorEngine.generate(42,5,100)
 expect(navigatorEngine.result(failing,play(failing,()=>0)).stats.attempts.map(row=>row.length)).toEqual([7,6,6,6,6,6])
})
it('scores the correct prefix only, averages six attempts and replays exactly',()=>{
 const round=navigatorEngine.generate(1,3,50),events=play(round,(_i,length)=>length-1)
 const result=navigatorEngine.result(round,events)
 expect(result.q).toBeCloseTo(result.stats.attempts.reduce((sum,row)=>sum+row.correct/row.length,0)/6)
 expect(result.passedAntiAfk).toBe(true)
 expect(result.stats.bestRoute).toBe(3)
 expect(navigatorEngine.result(JSON.parse(JSON.stringify(round)),JSON.parse(JSON.stringify(events)))).toEqual(result)
 expect(navigatorEngine.result(round,play(round,()=>0))).toMatchObject({q:0,passedAntiAfk:true})
})
it('accepts forward/reverse routes, excludes red flashes and rejects an incorrect first tap',()=>{
 for(let rank=1;rank<=5;rank++)expect(navigatorEngine.result(navigatorEngine.generate(42,rank,70),play(navigatorEngine.generate(42,rank,70)))).toMatchObject({q:1,passedAntiAfk:true})
 const round=navigatorEngine.generate(42,4,1),plan=navigatorAttempt(round,0,round.startLength)
 const result=navigatorEngine.result(round,[{type:'start',attempt:0,atMs:0},{type:'ready',attempt:0,atMs:plan.inputDelay},{type:'tap',attempt:0,beacon:plan.flashes.find(row=>row.false)!.beacon,atMs:plan.inputDelay+1}])
 expect(result.stats.attempts[0]?.correct).toBe(0)
})
it('enforces the exact 20-second idle boundary, resets after taps and requires six completed attempts',()=>{
 const round=navigatorEngine.generate(42,1,1),plan=navigatorAttempt(round,0,round.startLength)
 const beginning:NavigatorEvent[]=[{type:'start',attempt:0,atMs:0},{type:'ready',attempt:0,atMs:plan.inputDelay}]
 expect(navigatorEngine.result(round,[...beginning,{type:'tap',attempt:0,beacon:plan.expected[0],atMs:plan.inputDelay+19999}]).stats.attempts).toHaveLength(0)
 expect(navigatorEngine.result(round,[...beginning,{type:'tap',attempt:0,beacon:plan.expected[0],atMs:plan.inputDelay+20000}]).stats.attempts[0]?.timedOut).toBe(true)
 const slow=[...beginning,...plan.expected.map((beacon,i)=>({type:'tap' as const,attempt:0,beacon,atMs:plan.inputDelay+(i+1)*19999}))]
 expect(navigatorEngine.result(round,slow).stats.attempts[0]).toMatchObject({correct:3,timedOut:false})
 expect(navigatorEngine.result(round,play(round,(_i,length)=>length,2)).passedAntiAfk).toBe(false)
 expect(navigatorEngine.result(round,[])).toMatchObject({q:0,passedAntiAfk:false})
})
it('ignores taps during preview and cannot restart or skip an unfinished attempt',()=>{
 const round=navigatorEngine.generate(42,1,1)
 const events:NavigatorEvent[]=[{type:'start',attempt:0,atMs:0},{type:'tap',attempt:0,beacon:0,atMs:1},{type:'start',attempt:1,atMs:2}]
 expect(navigatorEngine.result(round,events)).toMatchObject({q:0,passedAntiAfk:false,stats:{attempts:[]}})
})
