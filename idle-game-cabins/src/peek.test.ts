import { afterEach,expect,it } from 'vitest'
import { applyCabins,initialCabins,emptyRelationship,peekWindows,peekFor,relationship,upgradeCabins,dayFromNumber,dayNumber,hash,valeHeard,type CabinsFacts,type CabinsState } from './logic'
import { stories } from './content/stories'
const added:string[]=[]
afterEach(()=>{for(const id of added.splice(0))delete stories[id]})
function facts(day='2026-12-09',ownedHeroes=['vale']):CabinsFacts{return {serverDay:day,nowMs:0,ownedHeroes,today:null,yesterday:null,balances:{credits:100000,heroXp:100000,essence:10000,crystals:10}}}
function fixture(){const f=facts(),w=peekWindows(f.serverDay!,f.ownedHeroes)[0]!;f.nowMs=w.startMs;return {f,w,s:initialCabins()}}
it('uses the exact start hash and 60–120 minute duration, includes start and excludes end/day mismatch',()=>{
 const {f,w,s}=fixture(),day=f.serverDay!,midnight=dayNumber(day)*86400000-5*3600000
 expect(w.startMs).toBe(midnight+(480+hash(day+'|vale|peek')%661)*60000)
 expect(w.endMs-w.startMs).toBe((60+hash(day+'|vale|peek-length')%61)*60000)
 expect(peekFor(s,{...f,nowMs:w.startMs-1},'vale')?.available).toBe(false)
 expect(peekFor(s,f,'vale')?.available).toBe(true)
 expect(peekFor(s,{...f,nowMs:w.endMs-1},'vale')?.available).toBe(true)
 expect(peekFor(s,{...f,nowMs:w.endMs},'vale')?.available).toBe(false)
 expect(applyCabins(s,{type:'peek',day:'2026-12-08',heroId:'vale'},f)).toBeNull()
 expect(peekFor(s,f,'lyra')).toBeNull()
})
it('keeps a year of windows before 21:00 with at most two simultaneous windows; overflowing windows are omitted',()=>{
 const ids=Array.from({length:30},(_,i)=>'test-'+String(i).padStart(2,'0'))
 for(const id of ids){stories[id]=stories.vale!;added.push(id)}
 let shifted=false,omitted=false
 for(let n=0;n<365;n++){
  const day=dayFromNumber(dayNumber('2026-01-01')+n),midnight=dayNumber(day)*86400000-5*3600000,windows=peekWindows(day,ids)
  expect(windows).toEqual(peekWindows(day,[...ids].reverse()))
  omitted ||=windows.length<ids.length
  for(const w of windows){
   const original=midnight+(480+hash(day+'|'+w.heroId+'|peek')%661)*60000
   expect(w.startMs).toBeGreaterThanOrEqual(original);shifted ||=w.startMs>original
   expect(w.endMs).toBeLessThanOrEqual(midnight+21*3600000)
   expect(w.endMs-w.startMs).toBeGreaterThanOrEqual(60*60000);expect(w.endMs-w.startMs).toBeLessThanOrEqual(120*60000)
   for(const time of [w.startMs,w.endMs-1])expect(windows.filter(x=>x.startMs<=time&&x.endMs>time).length).toBeLessThanOrEqual(2)
  }
 }
 expect(shifted).toBe(true);expect(omitted).toBe(true)
})
it('grants one ordered clue per day, preserves trust/resources, rejects repeats/outside windows and hides after all clues',()=>{
 let s:CabinsState={version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{vale:{...emptyRelationship(),trust:50}}}}
 let f=facts()
 for(let i=0;i<9;i++){
  const day=dayFromNumber(dayNumber('2026-12-09')+i);f={...f,serverDay:day,nowMs:peekWindows(day,['vale'])[0]!.startMs}
  const action={type:'peek',day,heroId:'vale'},before=JSON.stringify(s)
  expect(peekFor(s,f,'vale')?.clueIndex).toBe(i)
  expect(applyCabins(s,action,{...f,nowMs:f.nowMs-1})).toBeNull()
  const out=applyCabins(s,action,f)!
  expect(JSON.stringify(s)).toBe(before);expect(out.balances).toEqual(f.balances);expect(out.grant).toEqual({credits:0,heroXp:0,essence:0,crystals:0})
  s=out.state
  expect(relationship(s,'vale')).toMatchObject({trust:50,flags:valeHeard.slice(0,i+1).map(clue=>clue.flag),peekDay:day})
  expect(applyCabins(s,action,f)).toBeNull()
 }
 expect(peekFor(s,f,'vale')).toBeNull()
})
it('upgrades frozen module v2 on a copy without changing existing values',()=>{
 const old={version:2,data:{heroes:{vale:{trust:62,comfort:3,topics:[0],failedTopics:{'1':'2026-12-08'},chapters:[0]}},completed:[],requestAnchor:'2026-12-10'}},copy=JSON.stringify(old)
 const out=upgradeCabins(old)
 expect(out).toEqual({version:5,data:{...old.data,nyGifts:{},nyScenes:{},heroes:{vale:{...old.data.heroes.vale,clues:[],peekDay:null,arcs:{},flags:[],sceneDay:null}}}})
 expect(JSON.stringify(old)).toBe(copy)
})
it('keeps one clue and two short reactions per registered topic',()=>{
 for(const topic of stories.vale!.topics){expect(topic.clue.lines.length).toBeGreaterThanOrEqual(2);expect(topic.clue.lines.length).toBeLessThanOrEqual(3);expect(topic.clue.hint).toBeTruthy();for(const reaction of [topic.goodReaction,topic.badReaction])expect(reaction.split(/\s+/).length).toBeLessThanOrEqual(12)}
})
