import { dayOrdinal,dayFromOrdinal } from '../../idle-game/src/core'
import type { FeedDay } from '../../idle-game/src/meta/state'
import { validFeed } from '../../idle-game/src/meta/shtab'
import { feedRewardFacts } from '../../idle-game/src/meta/feed-rewards'
export interface TreeYear {lights:number;lit:Record<string,number>;level:number}
export type EventsData = Record<string,TreeYear>
export interface EventsState {version:number;data:Record<string,unknown>}
export interface TreeFacts {serverDay:string|null;today:FeedDay|null;yesterday:FeedDay|null}
export const EVENTS_VERSION=1
export const treeLevels=[
 {lights:30,crystals:300,items:{}},{lights:70,crystals:0,items:{ticket:1}},
 {lights:120,crystals:0,items:{'capsule-24':1}},{lights:180,crystals:500,items:{}},
 {lights:250,crystals:0,items:{'gear-box-epic':1}},{lights:320,crystals:0,items:{ticket:2}},
 {lights:390,crystals:800,items:{}},{lights:460,crystals:0,items:{'gear-box-legendary':1}},
 {lights:530,crystals:0,items:{ticket:3}},{lights:600,crystals:1500,items:{}},
] as readonly {lights:number;crystals:number;items:Record<string,number>}[]
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype
const uint=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0
const validDay=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(dayOrdinal(day))&&dayFromOrdinal(dayOrdinal(day))===day
export const treeAccruing=(day:string|null|undefined)=>!!day&&validDay(day)&&day.slice(5,7)==='12'&&day.slice(8)>='18'&&day.slice(8)<='31'
export function treeYear(day:string|null|undefined):string|null {
 if(!day||!validDay(day))return null
 if(treeAccruing(day))return day.slice(0,4)
 return day.slice(5,7)==='01'&&day.slice(8)<='14'?String(Number(day.slice(0,4))-1):null
}
const levelFor=(lights:number)=>treeLevels.filter(level=>lights>=level.lights).length
export const initialEvents=():EventsState=>({version:EVENTS_VERSION,data:{}})
export const cloneEvents=(state:EventsState):EventsState=>JSON.parse(JSON.stringify(state)) as EventsState
export function validateEvents(data:unknown,version=EVENTS_VERSION):data is EventsData {
 if(version!==1||!record(data))return false
 for(const [year,tree] of Object.entries(data)){
  if(!/^[1-9]\d{3}$/.test(year)||!record(tree)||Object.keys(tree).sort().join(',')!=='level,lights,lit'||!uint(tree.lights)||!uint(tree.level)||!record(tree.lit))return false
  let sum=0
  for(const [day,count] of Object.entries(tree.lit)){
   if(!treeAccruing(day)||day.slice(0,4)!==year||!uint(count)||count===0||count>60)return false
   sum+=count
  }
  if(sum!==tree.lights||tree.level!==levelFor(sum))return false
 }
 return true
}
export const eventsMigrations:Readonly<Record<number,(data:Record<string,unknown>)=>Record<string,unknown>>>={}
export function upgradeEvents(state:EventsState):EventsState {
 if(state.version>EVENTS_VERSION)throw Error('FUTURE_SCHEMA')
 if(!Number.isSafeInteger(state.version)||state.version<1||!validateEvents(state.data,state.version))throw Error('INVALID_EVENTS')
 let data=cloneEvents(state).data
 for(let version=state.version;version<EVENTS_VERSION;version++){
  const migrate=eventsMigrations[version];if(!migrate)throw Error('MISSING_EVENTS_MIGRATION')
  data=migrate(data);if(!validateEvents(data,version+1))throw Error('INVALID_EVENTS')
 }
 return {version:EVENTS_VERSION,data}
}
export function treeFor(state:EventsState,day:string|null|undefined):TreeYear|null {
 const year=treeYear(day);if(!year)return null
 const current=upgradeEvents(state)
 return (current.data as EventsData)[year]??{lights:0,lit:{},level:0}
}
export const treeStar=(state:EventsState,day:string|null|undefined)=>treeFor(state,day)?.level===10
export function treeBreakdown(feed:FeedDay){
 if(!validFeed(feed))return null
 const facts=feedRewardFacts(feed)
 return [
  {label:'Сон',lights:(facts.bedtime?10:0)+(facts.idealSleep?5:0)},
  {label:'Главное',lights:facts.mainTask?15:0},{label:'Штанга',lights:facts.barbell?10:0},
  {label:'Привычки',lights:Math.floor(facts.habitsRatio*10)},
  {label:'Отжимания и приседания',lights:Math.min(10,Math.floor(((feed.pushups??0)+(feed.squats??0))/5))},
 ]
}
export function treeAvailable(state:EventsState,day:string,facts:TreeFacts){
 if(!treeAccruing(facts.serverDay)||!treeAccruing(day)||day.slice(0,4)!==facts.serverDay?.slice(0,4))return null
 const distance=dayOrdinal(facts.serverDay!)-dayOrdinal(day)
 if(distance!==0&&distance!==1)return null
 const feed=[facts.today,facts.yesterday].find(feed=>feed?.day===day)
 if(!feed)return null
 const breakdown=treeBreakdown(feed);if(!breakdown)return null
 const total=breakdown.reduce((sum,part)=>sum+part.lights,0),tree=treeFor(state,facts.serverDay)!
 const delta=total-(tree.lit[day]??0)
 return delta>0?{delta,total,breakdown}:null
}
export function lightTree(state:EventsState,day:string,facts:TreeFacts){
 const available=treeAvailable(state,day,facts);if(!available)return null
 const next=upgradeEvents(state),year=facts.serverDay!.slice(0,4),data=next.data as EventsData
 const tree=data[year]??={lights:0,lit:{},level:0},oldLevel=tree.level
 tree.lit[day]=available.total;tree.lights+=available.delta;tree.level=levelFor(tree.lights)
 let crystals=0
 const items:Record<string,number>={}
 for(const reward of treeLevels.slice(oldLevel,tree.level)){
  crystals+=reward.crystals
  for(const [id,count] of Object.entries(reward.items))items[id]=(items[id]??0)+count
 }
 return {state:next,crystals,items,...available}
}
