import { expect,it } from 'vitest'
import { activeEvents,trustData,hash,applyCabins,initialCabins,upgradeCabins,emptyTrustData,emptyRelationship,relationship,requestFor,dailyEvents,dayFromNumber,dayNumber,dialogueFor,cabinsActivity,sparkDuration,type CabinsFacts,type CabinsState,type TrustData } from './logic'
import { dialogues,comfortPrices,valeTopics } from './content/trust'
const amounts=(credits=1e6,heroXp=1e6,essence=1e6)=>({credits,heroXp,essence,crystals:0})
const dayFacts=(day:string)=>({day,sleep_logged:false,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false})
const at=(day:string,hour=12)=>Date.parse(day+'T00:00:00Z')+(hour-5)*3600000
const facts=(day='2026-12-09',ownedHeroes=['vale']):CabinsFacts=>({serverDay:day,nowMs:at(day),ownedHeroes,today:dayFacts(day),yesterday:dayFacts(dayFromNumber(dayNumber(day)-1)),balances:amounts()})
function apply(state:CabinsState,action:unknown,f:CabinsFacts){const out=applyCabins(state,action,f);if(!out)throw Error('Action rejected: '+JSON.stringify(action));return out}
function withTrust(trust:number):CabinsState{return {version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{vale:{...emptyRelationship(),trust}}}}}
const eventFacts=(kind:'dialogue'|'gift',state=initialCabins(),day='2026-12-09')=>{const f=facts(day),event=dailyEvents(day,f.ownedHeroes).find(e=>e.kind===kind)!;f.nowMs=event.startMs;expect(activeEvents(state,f)).toContainEqual(event);return {f,event}}
it('migrates strict v1 data without loss or mutation and rejects future data',()=>{
 const old={version:1,data:{}},out=upgradeCabins(old)
 expect(out).toEqual({version:5,data:emptyTrustData()});expect(old).toEqual({version:1,data:{}})
 expect(()=>upgradeCabins({version:1,data:{extra:1}})).toThrow('INVALID_CABINS')
 expect(()=>upgradeCabins({version:6,data:{}})).toThrow('FUTURE_SCHEMA')
 expect(relationship(out,'new')).toEqual(emptyRelationship())
})
it('schedules a deterministic year with three dialogues/two gifts, 08–21 windows and six-day topic spacing',()=>{
 const heroes=['vale','lyra','mia','nox','tara','seira'],last=new Map<number,number>()
 for(let n=0;n<365;n++){
  const day=dayFromNumber(dayNumber('2026-01-01')+n),events=dailyEvents(day,heroes)
  expect(events).toEqual(dailyEvents(day,[...heroes].reverse()))
  expect(events.filter(e=>e.kind==='dialogue')).toHaveLength(3);expect(events.filter(e=>e.kind==='gift')).toHaveLength(2)
  expect(new Set(events.map(e=>e.heroId)).size).toBe(5)
  for(const e of events){
   expect(e.startMs).toBeGreaterThanOrEqual(at(day,8));expect(e.startMs).toBeLessThanOrEqual(at(day,17))
   expect(e.endMs).toBeLessThanOrEqual(at(day,21));expect(e.endMs-e.startMs).toBeGreaterThanOrEqual(3*3600000);expect(e.endMs-e.startMs).toBeLessThanOrEqual(6*3600000)
   if(e.kind==='dialogue'){expect(n-(last.get(e.topic)??-100)).toBeGreaterThanOrEqual(6);last.set(e.topic,n)}
  }
 }
})
it('gifts cost exactly the selected resource, reject insufficient funds and cannot repeat after acquiring a heroine',()=>{
 for(const [gift,currency,cost] of [['sweets','credits',500],['book','heroXp',500],['flower','essence',10]] as const){
  const s=initialCabins(),{f,event}=eventFacts('gift',s),action={type:'gift',day:event.day,line:event.line,heroId:event.heroId,gift}
  expect(applyCabins(s,action,{...f,balances:{...f.balances,[currency]:cost-1}})).toBeNull()
  const out=apply(s,action,f);expect(out.balances[currency]).toBe(f.balances[currency]-cost);expect(relationship(out.state,'vale').trust).toBe(3)
  const after={...f,ownedHeroes:['vale','new-hero']},newEvent=dailyEvents(event.day,after.ownedHeroes).find(e=>e.line===event.line)!
  expect(applyCabins(out.state,{...action,heroId:newEvent.heroId},after)).toBeNull()
  expect(applyCabins(s,action,{...f,nowMs:event.endMs})).toBeNull()
  expect(s).toEqual(initialCabins())
 }
})
it('dialogue answers are shuffled and checked; wrong answers end the event, expired/wrong hero/duplicates fail',()=>{
 const s=initialCabins(),{f,event}=eventFacts('dialogue',s),dialogue=dialogueFor(event,s),action={type:'dialogue',day:event.day,line:event.line,heroId:'vale',answer:dialogue.correct}
 const correct=apply(s,action,f);expect(relationship(correct.state,'vale').trust).toBe(2)
 const bad=apply(s,{...action,answer:dialogue.answers.find(v=>v!==dialogue.correct)!},f)
 expect(relationship(bad.state,'vale').trust).toBe(0);expect(applyCabins(bad.state,action,f)).toBeNull()
 expect(applyCabins(s,{...action,heroId:'lyra'},f)).toBeNull();expect(applyCabins(s,action,{...f,nowMs:event.endMs})).toBeNull()
 expect(new Set(Array.from({length:20},(_,n)=>dialogueFor({...event,day:dayFromNumber(dayNumber(event.day)+n)},s).answers.join('|'))).size).toBeGreaterThan(1)
})
function requestKind(kind:number){
 for(let n=0;n<120;n++){
  const f=facts(dayFromNumber(dayNumber('2026-01-01')+n));f.today={...f.today!,pushups:0,squats:0};f.yesterday={...f.yesterday!,pushups:0,squats:0}
  const r=requestFor(initialCabins(),f);if(r?.kind===kind&&r.day===f.serverDay)return {f,r}
 }
 throw Error('No request fixture')
}
it('requests accept facts on either window day, sleep only on day two, then wait until the next day',()=>{
 for(const kind of [0,1,2,3,4]){
  const {f,r}=requestKind(kind),s=initialCabins(),second=dayFromNumber(dayNumber(r.day)+1)
  const complete={...dayFacts(r.day),main_task_done:true,workout_done:true,sleep_logged:true,bed_before_target:true,wake_before_target:true,pushups:20,squats:20}
  const first={...f,today:complete}
  expect(requestFor(s,first)?.ready).toBe(kind!==2)
  const next={...f,serverDay:second,nowMs:at(second,12),today:{...complete,day:second},yesterday:dayFacts(r.day)}
  expect(requestFor(s,next)?.ready).toBe(true)
  expect(requestFor(s,{...next,today:dayFacts(second),yesterday:complete})?.ready).toBe(kind!==2)
  const out=apply(s,{type:'request',day:r.day,heroId:r.heroId},next)
  expect(relationship(out.state,r.heroId).trust).toBe(5)
  expect(requestFor(out.state,next)).toBeNull()
  const tomorrow=dayFromNumber(dayNumber(second)+1)
  expect(requestFor(out.state,{...next,serverDay:tomorrow,nowMs:at(tomorrow,8)})?.day).toBe(tomorrow)
  expect(requestFor(s,{...next,today:{...complete,day:dayFromNumber(dayNumber(r.day)-1)},yesterday:dayFacts(r.day)})?.ready).toBe(false)
 }
})
it('unanchored requests cycle by day parity, missed windows move on, and missing repetition fields fall back',()=>{
 const {f,r}=requestKind(3)
 const fallback={...f,today:{...dayFacts(f.serverDay!),main_task_done:true},yesterday:dayFacts(r.day)}
 expect(requestFor(initialCabins(),fallback)).toMatchObject({kind:0,ready:true})
 const later=dayFromNumber(dayNumber(r.day)+2)
 expect(requestFor(initialCabins(),{...f,serverDay:later,nowMs:at(later,8)})?.day).toBe(later)
 expect(dayNumber(r.day)%2).toBe(0)
 expect(requestFor(initialCabins(),{...f,nowMs:at(r.day,7)})).toBeNull()
 expect(requestFor(initialCabins(),{...f,serverDay:null})).toBeNull()
})
it('topics unlock by trust, fail until tomorrow, pay once and chapters can be marked only after unlock',()=>{
 for(const trust of [0,25,50,75]){
  let s=withTrust(trust);const f=facts(),i=valeTopics.findIndex(t=>t.trust===trust),t=valeTopics[i]!
  const action={type:'topic',day:f.serverDay!,heroId:'vale',topic:i,answer:t.bad}
  s=apply(s,action,f).state
  expect(applyCabins(s,{...action,answer:t.good},f)).toBeNull()
  const day=dayFromNumber(dayNumber(f.serverDay!)+1),tomorrow={...f,serverDay:day,nowMs:at(day)}
  s=apply(s,{...action,day,answer:t.good},tomorrow).state
  expect(relationship(s,'vale').trust).toBe(trust+2)
  expect(applyCabins(s,{...action,day,answer:t.good},tomorrow)).toBeNull()
 }
 for(let chapter=0;chapter<4;chapter++){
  const action={type:'chapter',heroId:'vale',chapter},trust=(chapter+1)*25
  expect(applyCabins(withTrust(trust-1),action,facts())).toBeNull()
  const out=apply(withTrust(trust),action,facts())
  expect(relationship(out.state,'vale').trust).toBe(trust)
  expect(relationship(out.state,'vale').chapters).toContain(chapter)
  expect(applyCabins(out.state,action,facts())).toBeNull()
 }
})
it('all five comfort levels charge the approved prices, cap trust at 100, prune three days and reject forged actions',()=>{
 let s=withTrust(98),f=facts()
 for(let level=2;level<=5;level++){
  const cost=comfortPrices[level-2]!,out=apply(s,{type:'comfort',heroId:'vale',level},f)
  expect(out.balances.credits).toBe(f.balances.credits-cost.credits);expect(out.balances.essence).toBe(f.balances.essence-cost.essence)
  s=out.state;f={...f,balances:out.balances};expect(relationship(s,'vale')).toMatchObject({trust:100,comfort:level})
 }
 expect(applyCabins(s,{type:'comfort',heroId:'vale',level:6},f)).toBeNull()
 expect(applyCabins(s,{type:'chapter',heroId:'vale',chapter:0,reward:5},f)).toBeNull()
 const data=s.data as TrustData
 data.completed=Array.from({length:4},(_,n)=>({day:dayFromNumber(dayNumber(f.serverDay!)-n),line:'gift-0',heroId:'vale'}))
 const out=apply(s,{type:'chapter',heroId:'vale',chapter:0},f)
 expect((out.state.data as TrustData).completed).toHaveLength(3)
 expect(cabinsActivity(out.state,f)).toBe(true)
 expect(sparkDuration(50)).toBe(700);expect(sparkDuration(75)).toBe(525);expect(sparkDuration(100)).toBe(350)
})

it('uses the shared migration chain for v1 through v5 without changing their data',()=>{
 const oldRoom={trust:17,comfort:2,topics:[],failedTopics:{},chapters:[]}
 const v2={heroes:{vale:oldRoom},completed:[],requestAnchor:null}
 const v3={...v2,heroes:{vale:{...oldRoom,clues:[],peekDay:null}}}
 const v4={...v3,nyGifts:{},nyScenes:{}}
 const v5={...v4,heroes:{vale:{...v4.heroes.vale,arcs:{},flags:[],sceneDay:null}}}
 for(const [index,data] of [{},v2,v3,v4,v5].entries()){
  const state={version:index+1,data},before=JSON.stringify(state)
  expect(trustData(state)).toEqual(index===0?emptyTrustData():v5)
  expect(JSON.stringify(state)).toBe(before)
 }
 expect(trustData({version:5,data:v5})).toBe(v5)
 expect(()=>trustData({version:6,data:{}})).toThrow('FUTURE_SCHEMA')
})
it('keeps the existing twenty-topic rotation unchanged over a full year',()=>{
 expect(dialogues).toHaveLength(20)
 const oldOrder=dialogues.map((_,i)=>i).sort((a,b)=>hash('topics|'+a)-hash('topics|'+b))
 for(let n=0;n<365;n++){
  const day=dayFromNumber(dayNumber('2026-01-01')+n)
  expect(dailyEvents(day,['vale']).map(e=>e.topic)).toEqual(Array.from({length:5},(_,lane)=>oldOrder[((dayNumber(day)*3+lane)%20+20)%20]))
 }
})
