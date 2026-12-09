import { expect,it,vi } from 'vitest'
import { commandNeedsFeed,createInitialState,treeFor,type SaveState,type WireSaveState } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { GameSync,type SyncView } from './sync'
import type { GameRecord } from './replay'
import type { CommitPayload,GameFeed } from '../infra'
const now=Date.parse('2026-12-18T12:00:00Z'),day='2026-12-18'
const today={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,main_task_done:true,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
const feed:GameFeed={server_now_ms:now,today,yesterday:{...today,day:'2026-12-17'}}
const command={type:'tree-light' as const,day}
it('identifies both commands that need feed facts',()=>{
 expect(commandNeedsFeed(command)).toBe(true)
 expect(commandNeedsFeed({type:'cabins',action:{}})).toBe(true)
 expect(commandNeedsFeed({type:'COLLECT_AFK'})).toBe(false)
})
it.each([false,true])('keeps lights and the level reward through render, send and acknowledgement, restart %s',async restart=>{
 let cached:GameRecord|null=null,view!:SyncView,version=1,state=createInitialState(42,now)
 let acknowledge!:()=>void
 const gate=new Promise<void>(resolve=>{acknowledge=resolve})
 const write=vi.fn(async(payload:CommitPayload<WireSaveState>)=>{
  await gate
  state=decodeState(payload.state,payload.schema_version);version++
  return version
 })
 const deps={clock:{nowMs:()=>now},seed:()=>42,key:()=> '00000000-0000-4000-8000-000000000001',eventAt:()=>new Date(now).toISOString(),
  feed:{load:async()=>feed},save:{load:async()=>({version,schemaVersion:state.schemaVersion,state,claims:[]}),write},
  cache:{load:()=>cached?decodeCache(cached):null,save:(next:GameRecord)=>{cached=JSON.parse(JSON.stringify(next)) as GameRecord}}}
 const make=()=>new GameSync(deps,next=>{view=next})
 let controller=make()
 await controller.sync()
 expect(controller.dispatch(command)).toBe(true)
 const assertReward=(state:SaveState)=>{
  expect(treeFor(state.events,day)).toEqual({lights:30,lit:{[day]:30},level:1})
  expect(state.balances.crystals).toBe(300)
  expect(state.rewardLog.filter(row=>row.source==='new-year-tree')).toHaveLength(1)
 }
 assertReward(view.state!);expect(view.pending).toBe(1)
 if(restart){controller.dispose();controller=make();controller.hydrate()}
 const sending=controller.sync()
 try{
  await vi.waitFor(()=>expect(write).toHaveBeenCalledOnce())
  assertReward(view.state!)
  const payload=write.mock.calls[0]![0]
  assertReward(payload.state as SaveState)
  expect(view.pending).toBe(1)
 }finally{acknowledge();await sending}
 assertReward(view.state!);assertReward(state);expect(view.pending).toBe(0)
 expect(controller.dispatch(command)).toBe(false)
 expect(view.actionError?.message).toContain('Не удалось зажечь огоньки')
 assertReward(view.state!)
 await controller.sync();expect(write).toHaveBeenCalledOnce();assertReward(view.state!)
 controller.dispose()
})
