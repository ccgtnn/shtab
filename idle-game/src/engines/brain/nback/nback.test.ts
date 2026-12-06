import { expect,it } from 'vitest'
import { nbackGenerate,nbackResult,nbackDistance,nbackTarget,nbackTrap,type NbackEvent,type NbackRound,type NbackChannel } from '../../index'
it('deterministic generation, exact targets and traps across all ranks and difficulty bands',()=>{
  for(const seed of [0,1,42,123456,0xffffffff])for(let rank=1;rank<=5;rank++)for(const d of [1,20,21,40,60,80,81,100]){
    const r=nbackGenerate(seed,rank,d)
    expect(r).toEqual(nbackGenerate(seed,rank,d))
    expect(r.stimuli).toHaveLength(20+r.n)
    expect(r.showMs).toBe(500)
    expect(r.channels).toHaveLength(rank===1?1:rank===2||rank===4?2:3)
    for(const channel of r.channels){
      expect(r.stimuli.filter((_,i)=>nbackTarget(r,i,channel))).toHaveLength(6)
      if(rank>=4){
        const traps=r.stimuli.flatMap((_,i)=>nbackTrap(r,i,channel)?[i]:[])
        expect(traps).toHaveLength(3)
        expect(traps.every(i=>!nbackTarget(r,i,channel))).toBe(true)
      }
    }
  }
})
it('distance bands and interval endpoints',()=>{
  for(let rank=1;rank<=5;rank++){
    const base=rank===5?2:1
    expect([1,20,21,40,41,60,61,80,81,100].map(d=>nbackDistance(rank,d))).toEqual([base,base,base+1,base+1,base+2,base+2,base+3,base+3,base+4,base+4])
  }
  expect(nbackGenerate(42,1,1).intervalMs).toBe(3000)
  expect(nbackGenerate(42,5,100).intervalMs).toBe(2000)
})
const round=nbackGenerate(42,5,100)
function events(r:NbackRound,respond:(i:number,c:NbackChannel)=>boolean,duplicate=false):NbackEvent[]{
  return r.stimuli.flatMap((_,index)=>{
    const atMs=index*r.intervalMs
    const result:NbackEvent[]=[{type:'stimulus',index,atMs}]
    for(const channel of r.channels)if(respond(index,channel)){
      result.push({type:'answer',index,channel,atMs:atMs+100})
      if(duplicate)result.push({type:'answer',index,channel,atMs:atMs+100})
    }
    return result
  })
}
it('perfect performance, inverse answers, inactivity and indiscriminate tapping',()=>{
  expect(nbackResult(round,events(round,(i,c)=>nbackTarget(round,i,c)))).toMatchObject({q:1,passedAntiAfk:true})
  expect(nbackResult(round,events(round,(i,c)=>i>=round.n&&!nbackTarget(round,i,c)))).toMatchObject({q:0,passedAntiAfk:true})
  expect(nbackResult(round,events(round,()=>false))).toMatchObject({q:0,passedAntiAfk:false})
  expect(nbackResult(round,events(round,()=>true))).toMatchObject({q:0,passedAntiAfk:true})
})
it('warmup taps do not score or count toward participation; repeated tap is idempotent',()=>{
  const perfect=events(round,(i,c)=>nbackTarget(round,i,c))
  const withWarmup=events(round,(i,c)=>i<round.n||nbackTarget(round,i,c),true)
  expect(nbackResult(round,withWarmup)).toEqual(nbackResult(round,perfect))
  expect(nbackResult(round,events(round,i=>i<round.n))).toMatchObject({q:0,passedAntiAfk:false})
})
it('computes per-channel hit minus false-alarm rate and requires all channels',()=>{
  const targets=round.stimuli.flatMap((_,i)=>nbackTarget(round,i,'position')?[i]:[])
  const non=round.stimuli.flatMap((_,i)=>i>=round.n&&!nbackTarget(round,i,'position')?[i]:[])
  const result=nbackResult(round,events(round,(i,c)=>c==='position'&&(targets.slice(0,3).includes(i)||non.slice(0,2).includes(i))))
  expect(result.stats.channels.position).toMatchObject({hits:3,misses:3,falseAlarms:2,correctRejections:12})
  expect(result.stats.channels.position?.q).toBeCloseTo(.5-2/14)
  expect(result.q).toBeCloseTo((.5-2/14)/3)
  expect(result.passedAntiAfk).toBe(false)
})
it('rejects late and wrong-step input',()=>{
  const input=events(round,()=>false)
  const index=round.n
  input.splice(index+1,0,{type:'answer',index:index-1,channel:'position',atMs:index*round.intervalMs+1},{type:'answer',index,channel:'position',atMs:(index+1)*round.intervalMs})
  expect(nbackResult(round,input)).toMatchObject({q:0,passedAntiAfk:false})
})
