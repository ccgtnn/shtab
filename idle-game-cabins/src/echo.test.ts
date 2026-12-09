import { expect,it } from 'vitest'
import { applyCabins,emptyRelationship,dailyEvents,dayNumber,dayFromNumber,dialogueFor,relationship,validateTrustData,newChapters,peekFor,peekWindows,type CabinsFacts,type CabinsState } from './logic'
import { stories,echoTopics,echoChapters,valeTopics,valeChapters } from './content/stories'
import { greetings } from './content/greetings'
const own=['echo','lyra','seira','mia']
const state=(trust:number,id='echo'):CabinsState=>({version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{[id]:{...emptyRelationship(),trust}}}})
function fixture(trust=50){
 const s=state(trust)
 for(let n=0;n<365;n++){
  const day=dayFromNumber(dayNumber('2026-12-09')+n),event=dailyEvents(day,own).find(e=>e.heroId==='echo'&&e.kind==='dialogue')
  if(event){const f:CabinsFacts={serverDay:day,nowMs:event.startMs,ownedHeroes:own,today:null,yesterday:null,balances:{credits:1e6,heroXp:1e6,essence:1e6,crystals:0}};return {s,event,f}}
 }
 throw Error('Missing Echo event')
}
it('keeps Vale registered unchanged and gives each story eight topics/four approved thresholds',()=>{
 expect(stories.vale).toMatchObject({title:'Последний с Ноктюрна',topics:valeTopics,chapters:valeChapters,special:{type:'truth',trust:50}})
 for(const story of Object.values(stories)){
  expect(story.topics.map(t=>t.trust)).toEqual([0,0,25,25,50,50,75,75])
  expect(story.chapters.map(c=>c.trust)).toEqual([25,50,75,100])
 }
 expect(echoChapters.map(c=>c.art)).toEqual(['hero-echo','hero-echo','hero-echo-home','hero-echo-home'])
})
it('starts the voice game at 50 only with three other received heroes, excludes herself and deterministically shuffles ids',()=>{
 const {s,event}=fixture()
 expect(dialogueFor(event,state(49),own).special).toBeNull()
 expect(dialogueFor(event,s,own.slice(0,3)).special).toBeNull()
 const d=dialogueFor(event,s,own)
 expect(d).toEqual(dialogueFor(event,s,[...own].reverse()))
 expect(d.special).toBe('voice');expect(d.question).toBe('Чей это голос?')
 expect(d.answers).toHaveLength(3);expect(new Set(d.answers).size).toBe(3)
 expect(d.answers).not.toContain('echo')
 expect(d.answers.every(id=>own.includes(id))).toBe(true)
 expect(d.story).toBe(greetings[d.correct]);expect(d.story).not.toBe(greetings.echo)
 expect(new Set(Array.from({length:20},(_,n)=>dialogueFor({...event,day:dayFromNumber(dayNumber(event.day)+n)},s,own).answers.join('|'))).size).toBeGreaterThan(1)
})
it('awards two only for the correct received heroine id, consumes wrong answers and rejects repeats or forged answers',()=>{
 const {s,event,f}=fixture(),d=dialogueFor(event,s,own)
 const action={type:'dialogue',day:event.day,line:event.line,heroId:'echo',answer:d.correct}
 const correct=applyCabins(s,action,f)!
 expect(relationship(correct.state,'echo').trust).toBe(52)
 expect(applyCabins(correct.state,action,f)).toBeNull()
 const wrong=applyCabins(s,{...action,answer:d.answers.find(id=>id!==d.correct)!},f)!
 expect(relationship(wrong.state,'echo').trust).toBe(50)
 expect(applyCabins(wrong.state,action,f)).toBeNull()
 expect(applyCabins(s,{...action,answer:'echo'},f)).toBeNull()
 expect(applyCabins(s,{...action,answer:greetings[d.correct]},f)).toBeNull()
 expect(relationship(s,'echo').trust).toBe(50)
})
it('uses registry thresholds for all Echo topics, tomorrow retries and chapter unlocks with the current module shape',()=>{
 const {f}=fixture()
 for(const [i,t] of echoTopics.entries()){
  const action={type:'topic',day:f.serverDay!,heroId:'echo',topic:i,answer:t.good}
  if(t.trust>0)expect(applyCabins(state(t.trust-1),action,f)).toBeNull()
  const out=applyCabins(state(t.trust),action,f)!
  expect(relationship(out.state,'echo')).toMatchObject({trust:t.trust+2,topics:[i]})
  expect(validateTrustData(out.state.data)).toBe(true)
  expect(applyCabins(out.state,action,f)).toBeNull()
  const failed=applyCabins(state(t.trust),{...action,answer:t.bad},f)!
  expect(applyCabins(failed.state,action,f)).toBeNull()
  const day=dayFromNumber(dayNumber(f.serverDay!)+1)
  expect(applyCabins(failed.state,{...action,day},{...f,serverDay:day,nowMs:f.nowMs+86400000})).not.toBeNull()
 }
 for(const [i,c] of echoChapters.entries()){
  const action={type:'chapter',heroId:'echo',chapter:i}
  expect(applyCabins(state(c.trust-1),action,f)).toBeNull()
  const out=applyCabins(state(c.trust),action,f)!
  expect(out.state.version).toBe(5);expect(relationship(out.state,'echo')).toMatchObject({trust:c.trust,chapters:[i]})
  expect(applyCabins(out.state,action,f)).toBeNull()
  expect(newChapters(state(c.trust),'echo').some(ch=>ch.index===i)).toBe(true)
 }
})
it('rejects unregistered heroes and accepts a new registry entry without any logic change',()=>{
 const {f}=fixture(),id='future-hero',s=state(100,id),facts={...f,ownedHeroes:[id]}
 const topic={type:'topic',day:f.serverDay!,heroId:id,topic:0,answer:echoTopics[0].good},chapter={type:'chapter',heroId:id,chapter:0}
 expect(applyCabins(s,topic,facts)).toBeNull();expect(applyCabins(s,chapter,facts)).toBeNull();expect(newChapters(s,id)).toEqual([])
 stories[id]={title:'Тестовая история',topics:echoTopics,chapters:echoChapters}
 try{
  expect(applyCabins(s,topic,facts)).not.toBeNull()
  const out=applyCabins(s,chapter,facts)!
  expect(validateTrustData(out.state.data)).toBe(true)
  expect(newChapters(s,id)).toHaveLength(4)
 }finally{delete stories[id]}
})


it('gives Echo ordered peek clues, preserves trust/resources and accepts all Echo progress',()=>{
 let s=state(100),f=fixture().f
 for(let i=0;i<8;i++){
  const day=dayFromNumber(dayNumber('2026-12-09')+i)
  f={...f,serverDay:day,nowMs:peekWindows(day,own).find(w=>w.heroId==='echo')!.startMs}
  expect(peekFor(s,f,'echo')).toMatchObject({available:true,clueIndex:i})
  const out=applyCabins(s,{type:'peek',day,heroId:'echo'},f)!
  expect(out.balances).toEqual(f.balances)
  expect(relationship(out.state,'echo')).toMatchObject({trust:100,clues:Array.from({length:i+1},(_,j)=>j),peekDay:day})
  expect(out.state.version).toBe(5);expect(validateTrustData(out.state.data)).toBe(true)
  s=out.state
 }
 expect(peekFor(s,f,'echo')).toBeNull()
 const room=relationship(s,'echo')
 const progress={...s.data,heroes:{echo:{...room,topics:[0,1,2,3,4,5,6,7],chapters:[0,1,2,3],failedTopics:{'1':f.serverDay!}}}}
 expect(validateTrustData(progress)).toBe(true)
})
it('provides short Echo reactions and one nonliteral clue scene for each topic',()=>{
 for(const topic of echoTopics){
  for(const reaction of [topic.goodReaction,topic.badReaction]){expect(reaction.length).toBeGreaterThan(0);expect(reaction.split(/\s+/).length).toBeLessThanOrEqual(12)}
  expect(topic.clue.lines.length).toBeGreaterThanOrEqual(2);expect(topic.clue.lines.length).toBeLessThanOrEqual(3)
  expect(topic.clue.hint).not.toContain(topic.good)
 }
})
