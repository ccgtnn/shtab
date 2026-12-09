import { expect,it } from 'vitest'
import { applyCommand,createInitialState,CURRENT_SCHEMA,treeFor,economyConfig,type SaveState,type FeedDay } from '../meta'
import { decodeState,decodeCache } from './save-codec'
import { replay } from './replay'
import { FutureSchema,type GameFeed } from '../infra'
const feed=(day='2026-12-18'):FeedDay=>({day,sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:true,workout_is_pr:false,main_task_done:true,habits_done:1,habits_total:1,habits_points_done:1,habits_points_total:1,pushups:25,squats:25})
const at=(day:string)=>Date.parse(day+'T12:00:00Z')
function run(state:SaveState,day:FeedDay){return applyCommand(state,{type:'tree-light',day:day.day},at(day.day),economyConfig,day.day,false,day.day,{serverDay:day.day,today:day,yesterday:feed('2026-12-17')})}
it('migrates v26 losslessly, preserves its exact in-flight payload and blocks future events',()=>{
 const current=createInitialState(42,0),{events,...base}=current;void events
 const old={...base,schemaVersion:26 as const,cabins:{version:3,data:{heroes:{},completed:[],requestAnchor:null}},balances:{...base.balances,crystals:1234}}
 const attempt={key:'00000000-0000-4000-8000-000000000027',eventAt:'2026-12-18T12:00:00.000Z',count:1,payload:{expected_version:1,schema_version:26,state:old,claims:[],sessions:[]}}
 const raw={initial:old,snapshot:{version:1,schemaVersion:26,state:old,claims:[]},pendingCommands:[{command:{type:'tree-light',day:'2026-12-18'},nowMs:at('2026-12-18')}],attempt},copy=JSON.stringify(raw)
 const decoded=decodeCache(raw)
 expect(decoded.initial).toEqual({...old,schemaVersion:CURRENT_SCHEMA,events:current.events,cabins:current.cabins})
 expect(decoded.attempt).toEqual(attempt);expect(JSON.stringify(raw)).toBe(copy)
 expect(()=>decodeState({...current,events:{version:2,data:null}},CURRENT_SCHEMA)).toThrow(FutureSchema)
 expect(()=>decodeCache({...raw,initial:{...current,events:{version:2,data:{}}}})).toThrow(FutureSchema)
 const uncertain={...attempt,payload:{...attempt.payload,schema_version:27,state:{...current,schemaVersion:27,events:{version:99,data:{future:true}}}}}
 expect(decodeCache({...raw,attempt:uncertain}).attempt).toEqual(uncertain)
})
it('grants the ten levels atomically through core resources and records their source',()=>{
 let state=createInitialState(42,at('2026-12-18'))
 for(let date=18;date<=27;date++){
  const day=feed('2026-12-'+date),before=JSON.stringify(state),out=run(state,day)
  expect(out.ok).toBe(true);expect(JSON.stringify(state)).toBe(before)
  if(!out.ok)throw Error(out.error)
  state=out.value.state
  expect(run(state,day).ok).toBe(false)
 }
 expect(treeFor(state.events,'2026-12-31')?.level).toBe(10)
 expect(state.balances.crystals).toBe(3100)
 expect(state.inventory).toMatchObject({ticket:6,'capsule-24':1,'gear-box-epic':1,'gear-box-legendary':1})
 const log=state.rewardLog.filter(row=>row.source==='new-year-tree')
 expect(log.reduce((sum,row)=>sum+row.amounts.crystals,0)).toBe(3100)
 expect(log.flatMap(row=>row.items).filter(item=>item.id==='ticket').reduce((sum,item)=>sum+item.count,0)).toBe(6)
})
it('rejects an unavailable reward without advancing data or paying resources',()=>{
 const state=createInitialState(42,at('2026-12-18'))
 const first=run(state,feed())
 if(!first.ok)throw Error(first.error)
 first.value.state.inventory.ticket=Number.MAX_SAFE_INTEGER
 const before=JSON.stringify(first.value.state)
 // Crossing 70 lights requires a ticket. A failed core grant rolls back the whole command.
 expect(run(first.value.state,feed('2026-12-19')).ok).toBe(false)
 expect(JSON.stringify(first.value.state)).toBe(before)
})
it('replays with fresh feed facts and rejects absent or stale server facts',()=>{
 const state=createInitialState(42,at('2026-12-18')),command={type:'tree-light' as const,day:'2026-12-18'}
 const record={initial:state,snapshot:{version:1,schemaVersion:28,state,claims:[]},pendingCommands:[{command,nowMs:at(command.day)}],attempt:null}
 expect(replay(record,null).dropped).toBe(1)
 const fresh={today:feed(),yesterday:feed('2026-12-17')} as GameFeed
 expect(treeFor(replay(record,fresh).state.events,command.day)?.lights).toBe(60)
 const empty={...fresh,today:{...feed(),sleep_logged:false,main_task_done:false,workout_done:false,habits_points_done:0,pushups:0,squats:0}}
 expect(replay(record,empty).dropped).toBe(1)
 expect(applyCommand(state,command,at(command.day)).ok).toBe(false)
})

it('rolls back tree data when the wallet cannot hold a level reward',()=>{
 const state=createInitialState(42,0);state.balances.crystals=Number.MAX_SAFE_INTEGER
 const before=JSON.stringify(state)
 expect(run(state,feed()).ok).toBe(false)
 expect(JSON.stringify(state)).toBe(before)
})
