import { applyArc,validateArcFields,valeHeard,type ArcProgress,type ArcAction } from './arcs'
import { cabinHolidayYear,newYearGiftAvailable,newYearGiftCrystals,newYearSceneAvailable } from './newyear'
import type { CabinsState,CabinsFacts,CabinsAmounts,CabinsEffect } from './logic'
import { dialogues,gifts,comfortPrices } from './content/trust'
import { storyFor } from './content/stories'
import { greetings } from './content/greetings'
export interface Relationship {arcs:Record<string,ArcProgress>;flags:string[];sceneDay:string|null;trust:number;comfort:number;topics:number[];failedTopics:Record<string,string>;chapters:number[];clues:number[];peekDay:string|null}
export interface TrustData extends Record<string,unknown> {heroes:Record<string,Relationship>;completed:{day:string;line:string;heroId:string}[];requestAnchor:string|null;nyGifts:Record<string,string[]>;nyScenes:Record<string,string[]>}
export type TrustAction = ArcAction
 | {type:'ny-gift';day:string;heroId:string}
 | {type:'ny-scene';day:string;heroId:string}
 | {type:'dialogue';day:string;line:string;heroId:string;answer:string}
 | {type:'gift';day:string;line:string;heroId:string;gift:string}
 | {type:'request';day:string;heroId:string}
 | {type:'topic';day:string;heroId:string;topic:number;answer:string}
 | {type:'chapter';heroId:string;chapter:number}
 | {type:'peek';day:string;heroId:string}
 | {type:'comfort';heroId:string;level:number}
const DAY=86400000,HOUR=3600000,OFFSET=5*HOUR
export const hash=(text:string)=>{let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h}
export const dayNumber=(day:string)=>Date.parse(day+'T00:00:00Z')/DAY
export const dayFromNumber=(n:number)=>new Date(n*DAY).toISOString().slice(0,10)
const validDay=(day:unknown):day is string=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isInteger(dayNumber(day))&&dayFromNumber(dayNumber(day))===day
const startOfDay=(day:string)=>dayNumber(day)*DAY-OFFSET
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key))
const integer=(n:unknown,min:number,max:number):n is number=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max
const heroId=(id:unknown):id is string=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(id)
const uniqueIndices=(v:unknown,max:number):v is number[]=>Array.isArray(v)&&v.every(n=>integer(n,0,max))&&new Set(v).size===v.length
export const emptyTrustData=():TrustData=>({heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}})
export const emptyRelationship=():Relationship=>({trust:0,comfort:1,topics:[],failedTopics:{},chapters:[],clues:[],peekDay:null,arcs:{},flags:[],sceneDay:null})
export function validateTrustData(data:unknown,version=5):data is TrustData {
 if(!record(data)||!exact(data,version>=4?['heroes','completed','requestAnchor','nyGifts','nyScenes']:['heroes','completed','requestAnchor'])||!record(data.heroes)||!Array.isArray(data.completed)||data.requestAnchor!==null&&!validDay(data.requestAnchor))return false
 for(const [id,room] of Object.entries(data.heroes)){
  if(!heroId(id)||!record(room)||!exact(room,version===2?['trust','comfort','topics','failedTopics','chapters']:version===3||version===4?['trust','comfort','topics','failedTopics','chapters','clues','peekDay']:['trust','comfort','topics','failedTopics','chapters','clues','peekDay','arcs','flags','sceneDay'])||!integer(room.trust,0,100)||!integer(room.comfort,1,5)||!uniqueIndices(room.topics,7)||!uniqueIndices(room.chapters,3)||!record(room.failedTopics))return false
  if(version>=5&&(!validateArcFields(room)||room.sceneDay!==null&&!validDay(room.sceneDay)))return false
  const story=storyFor(id)
  if(room.topics.some(i=>!story?.topics[i])||room.chapters.some(i=>!story?.chapters[i]))return false
  if(version>=3&&(!uniqueIndices(room.clues,(story?.topics.length??0)-1)||room.peekDay!==null&&!validDay(room.peekDay)))return false
  if(!Object.entries(room.failedTopics).every(([key,day])=>/^[0-7]$/.test(key)&&!!story?.topics[Number(key)]&&validDay(day)))return false
 }
 if(version>=4)for(const key of ['nyGifts','nyScenes'] as const){
  const years=data[key]
  if(!record(years))return false
  for(const [year,ids] of Object.entries(years))if(!/^[1-9]\d{3}$/.test(year)||!Array.isArray(ids)||!ids.every(heroId)||new Set(ids).size!==ids.length||key==='nyScenes'&&ids.some(id=>id!=='vale'&&id!=='echo'))return false
 }
 const seen=new Set<string>()
 for(const event of data.completed){
  if(!record(event)||!exact(event,['day','line','heroId'])||!validDay(event.day)||typeof event.line!=='string'||!(/^(dialogue-[0-2]|gift-[0-1])$/).test(event.line)||!heroId(event.heroId))return false
  const key=event.day+event.line;if(seen.has(key))return false;seen.add(key)
 }
 return true
}
export function validateTrustAction(action:unknown):action is TrustAction {
 if(!record(action)||!heroId(action.heroId))return false
 switch(action.type){
  case 'arc-start':return exact(action,['type','day','heroId','sceneId'])&&action.heroId==='vale'&&validDay(action.day)&&typeof action.sceneId==='string'&&/^[1-3]\.[1-3]$/.test(action.sceneId)
  case 'arc-answer':case 'arc-next':return exact(action,action.type==='arc-answer'?['type','heroId','sceneId','node','answer']:['type','heroId','sceneId','node'])&&action.heroId==='vale'&&typeof action.sceneId==='string'&&/^[1-3]\.[1-3]$/.test(action.sceneId)&&typeof action.node==='string'&&action.node.length<100&&(action.type!=='arc-answer'||integer(action.answer,0,2))
  case 'ny-gift':case 'ny-scene':return exact(action,['type','day','heroId'])&&validDay(action.day)
  case 'dialogue':return exact(action,['type','day','line','heroId','answer'])&&validDay(action.day)&&typeof action.line==='string'&&/^dialogue-[0-2]$/.test(action.line)&&typeof action.answer==='string'
  case 'gift':return exact(action,['type','day','line','heroId','gift'])&&validDay(action.day)&&typeof action.line==='string'&&/^gift-[0-1]$/.test(action.line)&&gifts.some(g=>g.id===action.gift)
  case 'peek':return exact(action,['type','day','heroId'])&&validDay(action.day)&&!!storyFor(action.heroId)?.topics.length
  case 'request':return exact(action,['type','day','heroId'])&&validDay(action.day)
  case 'topic':return exact(action,['type','day','heroId','topic','answer'])&&validDay(action.day)&&integer(action.topic,0,7)&&typeof action.answer==='string'
  case 'chapter':return exact(action,['type','heroId','chapter'])&&integer(action.chapter,0,3)
  case 'comfort':return exact(action,['type','heroId','level'])&&integer(action.level,2,5)
  default:return false
 }
}
export function migrateTrustV2(data:Record<string,unknown>):TrustData {
 if(!validateTrustData(data,2))throw new Error('INVALID_CABINS')
 const next=JSON.parse(JSON.stringify(data)) as TrustData
 for(const room of Object.values(next.heroes)){room.clues=[];room.peekDay=null}
 return next
}
export function migrateTrustV3(data:Record<string,unknown>):TrustData {
 if(!validateTrustData(data,3))throw new Error('INVALID_CABINS')
 return {...JSON.parse(JSON.stringify(data)),nyGifts:{},nyScenes:{}} as TrustData
}
export function migrateTrustV4(data:Record<string,unknown>):TrustData {
 if(!validateTrustData(data,4))throw new Error('INVALID_CABINS')
 const next=JSON.parse(JSON.stringify(data)) as TrustData
 for(const room of Object.values(next.heroes)){room.arcs={};room.flags=[];room.sceneDay=null}
 return next
}
export function trustData(state:CabinsState):TrustData {
 if(state.version===1&&record(state.data)&&!Object.keys(state.data).length)return emptyTrustData()
 if(state.version===2)return migrateTrustV4(migrateTrustV3(migrateTrustV2(state.data)))
 if(state.version===3)return migrateTrustV4(migrateTrustV3(state.data))
 if(state.version===4)return migrateTrustV4(state.data)
 if(state.version!==5||!validateTrustData(state.data))throw new Error('INVALID_CABINS')
 return state.data
}
export const relationship=(state:CabinsState,id:string)=>trustData(state).heroes[id]??emptyRelationship()
export interface CabinEvent {day:string;line:string;heroId:string;kind:'dialogue'|'gift';startMs:number;endMs:number;topic:number}
const pickHero=(day:string,line:string,owned:readonly string[])=>[...owned].sort((a,b)=>hash(day+'|'+line+'|'+a)-hash(day+'|'+line+'|'+b)||a.localeCompare(b))[0]
const topicOrder=dialogues.map((_,i)=>i).sort((a,b)=>hash('topics|'+a)-hash('topics|'+b))
export function dailyEvents(day:string,owned:readonly string[]):CabinEvent[]{
 if(!validDay(day))return []
 const ids=[...new Set(owned)].filter(heroId).sort(),used=new Set<string>(),events:CabinEvent[]=[]
 for(let lane=0;lane<5;lane++){
  const kind=lane<3?'dialogue':'gift',line=kind+'-'+(lane<3?lane:lane-3)
  const pool=ids.filter(id=>!used.has(id)),id=pickHero(day,line,pool.length?pool:ids)
  if(!id)continue
  used.add(id)
  const minute=480+hash(day+'|'+line+'|start')%541,duration=3+hash(day+'|'+line+'|length')%4
  const topic=topicOrder[((dayNumber(day)*3+lane)%20+20)%20]!
  events.push({day,line,heroId:id,kind,startMs:startOfDay(day)+minute*60000,endMs:startOfDay(day)+Math.min(1260,minute+duration*60)*60000,topic})
 }
 return events
}
export function activeEvents(state:CabinsState,facts:CabinsFacts){
 if(!facts.serverDay)return []
 const data=trustData(state)
 return dailyEvents(facts.serverDay,facts.ownedHeroes).filter(e=>facts.nowMs>=e.startMs&&facts.nowMs<e.endMs&&!data.completed.some(done=>done.day===e.day&&done.line===e.line))
}
export interface CabinDialogue {story:string;question:string;answers:string[];correct:string;lie:boolean;vale:boolean;special:'truth'|'voice'|null;title:string;success:string;failure:string;art?:string;artAlt?:string;sparkLabel?:string;caption?:string}
export function dialogueFor(event:CabinEvent,state:CabinsState,ownedHeroes:readonly string[]=[]):CabinDialogue {
 const salt=event.day+'|'+event.line+'|'+event.heroId,special=storyFor(event.heroId)?.special
 if(special&&relationship(state,event.heroId).trust>=special.trust){
  if(special.type==='truth'){
   const line=special.lines[hash(salt)%special.lines.length]!
   return {story:line.text,question:special.question,answers:['Правда','Врёт'],correct:line.lie?'Врёт':'Правда',lie:line.lie,vale:true,special:'truth',title:special.title,success:special.success,failure:special.failure,art:special.art,artAlt:special.artAlt,sparkLabel:special.sparkLabel}
  }
  const others=[...new Set(ownedHeroes)].filter(id=>id!==event.heroId&&Object.hasOwn(greetings,id)).sort((a,b)=>hash(salt+'|voice|'+a)-hash(salt+'|voice|'+b)||a.localeCompare(b))
  if(others.length>=3){
   const correct=others[0]!,answers=others.slice(0,3).sort((a,b)=>hash(salt+'|answer|'+a)-hash(salt+'|answer|'+b)||a.localeCompare(b))
   return {story:greetings[correct]!,question:special.question,answers,correct,lie:false,vale:false,special:'voice',title:special.title,success:special.success,failure:special.failure,caption:special.caption}
  }
 }
 const row=dialogues[event.topic]!
 const answers:string[]=[row[2],row[3],row[4]].sort((a,b)=>hash(salt+a)-hash(salt+b)||a.localeCompare(b))
 return {story:row[0],question:row[1],answers,correct:row[2],lie:false,vale:false,special:null,title:'Разговор',success:'Вы правда слушали!',failure:'Почти. Расскажу ещё раз в другой день'}
}
export const sparkDuration=(trust:number)=>700-350*Math.max(0,Math.min(1,(trust-50)/50))
export function requestFor(state:CabinsState,facts:CabinsFacts){
 if(!facts.serverDay||!validDay(facts.serverDay))return null
 const data=trustData(state),n=dayNumber(facts.serverDay),anchor=data.requestAnchor?dayNumber(data.requestAnchor):Math.floor(n/2)*2
 if(n<anchor)return null
 const first=anchor+Math.floor((n-anchor)/2)*2,day=dayFromNumber(first)
 if(facts.nowMs<startOfDay(day)+8*HOUR||facts.nowMs>=startOfDay(dayFromNumber(first+2))+4*HOUR)return null
 const hero=pickHero(day,'request',facts.ownedHeroes);if(!hero)return null
 let kind=hash(day+'|request-kind')%5
 const days=[facts.today,facts.yesterday].filter(d=>d&&dayNumber(d.day)>=first&&dayNumber(d.day)<=first+1)
 if(kind===3&&!days.some(d=>typeof d?.pushups==='number')||kind===4&&!days.some(d=>typeof d?.squats==='number'))kind=0
 const ready=days.some(d=>d&&(kind===0?d.main_task_done:kind===1?d.workout_done:kind===2?dayNumber(d.day)===first+1&&d.sleep_logged&&d.bed_before_target&&d.wake_before_target:kind===3?(d.pushups??0)>=20:(d.squats??0)>=20))
 const text=['Сделай главное дело дня','Потренируйся со штангой',n===first?'Ляг сегодня вовремя':'Запиши сон, посмотрим','20 отжиманий. Я считаю','20 приседаний. Можно со мной'][kind]!
 return {day,heroId:hero,kind,ready,text,endDay:dayFromNumber(first+1)}
}
export function newChapters(state:CabinsState,id:string){const room=relationship(state,id);return (storyFor(id)?.chapters??[]).map((c,i)=>({index:i,...c})).filter(c=>room.trust>=c.trust&&!room.chapters.includes(c.index))}
export interface PeekWindow {heroId:string;day:string;startMs:number;endMs:number}
export function peekWindows(day:string,owned:readonly string[]):PeekWindow[]{
 if(!validDay(day))return []
 const windows:PeekWindow[]=[],endOfDay=startOfDay(day)+21*HOUR
 for(const id of [...new Set(owned)].filter(id=>storyFor(id)?.topics.length).sort()){
  let startMs=startOfDay(day)+(480+hash(day+'|'+id+'|peek')%661)*60000
  const duration=(60+hash(day+'|'+id+'|peek-length')%61)*60000
  while(startMs+60*60000<=endOfDay){
   const endMs=Math.min(endOfDay,startMs+duration)
   const points=[startMs,...windows.filter(w=>w.startMs>startMs&&w.startMs<endMs).map(w=>w.startMs)].sort((a,b)=>a-b)
   const conflict=points.map(t=>windows.filter(w=>w.startMs<=t&&w.endMs>t)).find(active=>active.length>=2)
   if(!conflict){windows.push({heroId:id,day,startMs,endMs});break}
   startMs=Math.min(...conflict.map(w=>w.endMs))
  }
  // Approved overflow policy: if fewer than 60 minutes remain, omit today.
 }
 return windows
}
export function peekFor(state:CabinsState,facts:CabinsFacts,id:string){
 const room=relationship(state,id),story=storyFor(id),clueIndex=id==='vale'?valeHeard.findIndex(clue=>!room.flags.includes(clue.flag)):story?.topics.findIndex((_,i)=>!room.clues.includes(i))??-1
 if(clueIndex<0||!facts.ownedHeroes.includes(id))return null
 const window=facts.serverDay?peekWindows(facts.serverDay,facts.ownedHeroes).find(w=>w.heroId===id):undefined
 return {clueIndex,window,available:!!window&&facts.nowMs>=window.startMs&&facts.nowMs<window.endMs&&room.peekDay!==facts.serverDay}
}
export function cabinsActivity(state:CabinsState,facts:CabinsFacts){
 return facts.ownedHeroes.some(id=>newYearGiftAvailable(state,facts,id)||newYearSceneAvailable(state,facts,id))||activeEvents(state,facts).length>0||!!requestFor(state,facts)?.ready||facts.ownedHeroes.some(id=>newChapters(state,id).length>0)
}
const zero=():CabinsAmounts=>({credits:0,heroXp:0,essence:0,crystals:0})
export function applyTrust(data:Record<string,unknown>,raw:unknown,facts:CabinsFacts):CabinsEffect|null {
 if(!validateTrustData(data)||!validateTrustAction(raw)||!facts.ownedHeroes.includes(raw.heroId)||!facts.serverDay||!validDay(facts.serverDay)||!Number.isSafeInteger(facts.nowMs))return null
 const action=raw,state:CabinsState={version:5,data},room=data.heroes[action.heroId]??emptyRelationship(),next=JSON.parse(JSON.stringify(data)) as TrustData
 const target=next.heroes[action.heroId]??=emptyRelationship(),spend=zero(),grant=zero()
 const trust=(points:number)=>{target.trust=Math.min(100,target.trust+points)}
 if(action.type==='arc-start'||action.type==='arc-answer'||action.type==='arc-next'){
  if(!applyArc(target,action,facts))return null
 }else if(action.type==='ny-gift'){
  if(action.day!==facts.serverDay||!newYearGiftAvailable(state,facts,action.heroId))return null
  const year=cabinHolidayYear(facts.serverDay)!
  const received=next.nyGifts[year]??=[]
  received.push(action.heroId)
  grant.crystals=newYearGiftCrystals(room.trust)
 }else if(action.type==='ny-scene'){
  if(action.day!==facts.serverDay||!newYearSceneAvailable(state,facts,action.heroId))return null
  const year=cabinHolidayYear(facts.serverDay,true)!
  const seen=next.nyScenes[year]??=[]
  seen.push(action.heroId);trust(5)
 }else if(action.type==='gift'||action.type==='dialogue'){
  const event=activeEvents(state,facts).find(e=>e.day===action.day&&e.line===action.line&&e.heroId===action.heroId&&e.kind===action.type)
  if(!event)return null
  if(action.type==='gift'){
   const gift=gifts.find(g=>g.id===action.gift)!
   spend[gift.currency]=gift.cost;trust(3)
  }else{
   const dialogue=dialogueFor(event,state,facts.ownedHeroes)
   if(!dialogue.answers.includes(action.answer))return null
   if(dialogue.correct===action.answer)trust(2)
  }
  next.completed.push({day:event.day,line:event.line,heroId:event.heroId})
 }else if(action.type==='peek'){
  const peek=peekFor(state,facts,action.heroId)
  if(!peek?.available||action.day!==facts.serverDay)return null
  if(action.heroId==='vale')target.flags.push(valeHeard[peek.clueIndex]!.flag)
  else target.clues.push(peek.clueIndex)
  target.peekDay=facts.serverDay
 }else if(action.type==='request'){
  const request=requestFor(state,facts)
  if(!request?.ready||request.day!==action.day||request.heroId!==action.heroId)return null
  trust(5);next.requestAnchor=dayFromNumber(dayNumber(facts.serverDay)+1)
 }else if(action.type==='topic'){
  const topic=storyFor(action.heroId)?.topics[action.topic]
  if(!topic||room.trust<topic.trust||room.topics.includes(action.topic)||room.failedTopics[String(action.topic)]===facts.serverDay||action.day!==facts.serverDay||action.answer!==topic.good&&action.answer!==topic.bad)return null
  if(action.answer===topic.good){target.topics.push(action.topic);trust(2)}else target.failedTopics[String(action.topic)]=facts.serverDay
 }else if(action.type==='chapter'){
  const chapter=storyFor(action.heroId)?.chapters[action.chapter]
  if(!chapter||room.trust<chapter.trust||room.chapters.includes(action.chapter))return null
  target.chapters.push(action.chapter)
 }else{
  if(action.level!==room.comfort+1)return null
  const price=comfortPrices[room.comfort-1]!
  spend.credits=price.credits;spend.essence=price.essence
  target.comfort++;trust(5)
 }
 next.completed=next.completed.filter(e=>dayNumber(e.day)>=dayNumber(facts.serverDay!)-2&&dayNumber(e.day)<=dayNumber(facts.serverDay!))
 return {data:next,spend,grant}
}

export type CabinsRejection='CABINS_OFFLINE'|'CABINS_EXPIRED'|'CABINS_USED'|'CABINS_RESOURCES'|'CABINS_UNAVAILABLE'
export function cabinsErrorMessage(code:string){
 return ({CABINS_OFFLINE:'Нет серверного дня. Дождитесь связи с сервером.',CABINS_EXPIRED:'Это событие уже закончилось. Загляни позже.',CABINS_USED:'Это событие уже завершено.',CABINS_RESOURCES:'Не хватает ресурсов для покупки.',CABINS_UNAVAILABLE:'Сейчас это действие недоступно.'} as Record<string,string>)[code]??'Сейчас это действие недоступно.'
}
export function cabinsRejection(state:CabinsState,action:unknown,facts:CabinsFacts):CabinsRejection {
 if(!facts.serverDay)return 'CABINS_OFFLINE'
 if(!validateTrustAction(action))return 'CABINS_UNAVAILABLE'
 if(action.type==='ny-gift'||action.type==='ny-scene'){
  const year=cabinHolidayYear(action.day,action.type==='ny-scene')
  if(year&&(action.type==='ny-gift'?trustData(state).nyGifts:trustData(state).nyScenes)[year]?.includes(action.heroId))return 'CABINS_USED'
  return 'CABINS_UNAVAILABLE'
 }
 if(action.type==='gift'||action.type==='dialogue'){
  if(trustData(state).completed.some(e=>e.day===action.day&&e.line===action.line))return 'CABINS_USED'
  if(!activeEvents(state,facts).some(e=>e.day===action.day&&e.line===action.line&&e.heroId===action.heroId))return 'CABINS_EXPIRED'
 }
 if(action.type==='gift'){
  const gift=gifts.find(g=>g.id===action.gift)
  if(gift&&facts.balances[gift.currency]<gift.cost)return 'CABINS_RESOURCES'
 }
 if(action.type==='comfort'){
  const price=comfortPrices[relationship(state,action.heroId).comfort-1]
  if(price&&(facts.balances.credits<price.credits||facts.balances.essence<price.essence))return 'CABINS_RESOURCES'
 }
 return 'CABINS_UNAVAILABLE'
}
