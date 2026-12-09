import { mount,flushPromises } from '@vue/test-utils'
import { createPinia,setActivePinia } from 'pinia'
import { beforeEach,afterEach,expect,it,vi } from 'vitest'
import { createInitialState,economyConfig,type CabinsLogic,type SaveState,type WireSaveState,type Command } from '../meta'
import { type GameFeed,type CacheRecord,type CommitPayload } from '../infra'
import { decodeState } from './save-codec'
import { replay } from './replay'
import { GameSync,type SyncView } from './sync'
import { loadCabinsScreen } from '../meta'
const CabinsView=(await loadCabinsScreen()).default
const mock=vi.hoisted(()=>({now:0,session:vi.fn(),load:vi.fn(),feed:vi.fn(),write:vi.fn(),cache:vi.fn(),persist:vi.fn()}))
vi.mock('../infra',async original=>({...await original<typeof import('../infra')>(),systemClock:{nowMs:()=>mock.now},readSession:mock.session,onSessionChange:()=>()=>{},createSaveAdapter:()=>({load:mock.load,write:mock.write}),createFeedAdapter:()=>({load:mock.feed}),LocalCacheAdapter:class{load=mock.cache;save=mock.persist}}))
import { useGameStore } from './store'
const logic=await vi.importActual<CabinsLogic>('../../../idle-game-cabins/src/logic')
let record:CacheRecord<SaveState,Command,WireSaveState>|null=null,feed:GameFeed,state:SaveState,event:ReturnType<CabinsLogic['dailyEvents']>[number],version=1
const gift=()=>({type:'cabins' as const,action:{type:'gift',day:event.day,line:event.line,heroId:'vale',gift:'sweets'}})
function setup(offset=0){
 event=logic.dailyEvents('2026-12-09',['vale']).find(e=>e.kind==='gift')!
 mock.now=event.startMs+60000-offset
 state=createInitialState(42,mock.now);state.balances.credits=1000;state.heroes.vale={level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const day={day:event.day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 feed={server_now_ms:event.startMs+60000,today:day,yesterday:{...day,day:'2026-12-08'}}
 mock.load.mockImplementation(async()=>({version,schemaVersion:state.schemaVersion,state,claims:[]}));mock.feed.mockResolvedValue(feed)
 mock.write.mockImplementation(async(payload:CommitPayload<WireSaveState>)=>{state=decodeState(payload.state,payload.schema_version);return ++version})
 mock.persist.mockImplementation((next:typeof record)=>{record=JSON.parse(JSON.stringify(next)) as typeof record})
}
beforeEach(()=>{setActivePinia(createPinia());vi.clearAllMocks();version=1;record=null;history.replaceState({},'','/');mock.session.mockResolvedValue({user:{id:'fictional-captain'}});mock.cache.mockReturnValue(null);vi.spyOn(globalThis,'scrollTo').mockImplementation(()=>{});vi.stubGlobal('matchMedia',()=>({matches:true}))})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
it.each([0,10*3600000])('store gift survives pending replay and commit with server offset %s',async offset=>{
 setup(offset);const store=useGameStore();await store.start()
 try{
  expect(await store.dispatch(gift())).toBe(true)
  expect(store.view.state?.balances.credits).toBe(500)
  expect(logic.relationship(store.view.state!.cabins,'vale').trust).toBe(3)
  expect(mock.write).toHaveBeenCalledOnce()
  expect(state.balances.credits).toBe(500)
  const pending=mock.persist.mock.calls.map(call=>call[0] as typeof record).find(r=>r?.pendingCommands.length&&!r.attempt)!
  const again=replay(pending,feed)
  expect(again.dropped).toBe(0);expect(again.state.balances.credits).toBe(500)
  expect(logic.relationship(again.state.cabins,'vale').trust).toBe(3)
 }finally{store.stop()}
})
it('shows the gift immediately after the controller persists pending, before network commit',async()=>{
 setup();let view!:SyncView
 const controller=new GameSync({clock:{nowMs:()=>mock.now},seed:()=>42,key:()=> '00000000-0000-4000-8000-000000000001',eventAt:()=>new Date(mock.now).toISOString(),feed:{load:mock.feed},save:{load:mock.load,write:mock.write},cache:{load:()=>null,save:mock.persist}},next=>{view=next})
 await controller.sync()
 try{expect(controller.dispatch(gift())).toBe(true);expect(view.state?.balances.credits).toBe(500);expect(logic.relationship(view.state!.cabins,'vale').trust).toBe(3);expect(record?.pendingCommands).toHaveLength(1)}finally{controller.dispose()}
})
it('mounts CabinRoom → TrustInteraction with the real store dispatch prop',async()=>{
 setup(10*3600000);const store=useGameStore();await store.start()
 const w=mount(CabinsView,{props:{cabins:store.view.state!.cabins,heroes:economyConfig.heroes.catalog.map(h=>({...h,owned:h.id==='vale'})),artUrl:id=>id,phase:'day',nightDay:event.day,busy:false,facts:{serverDay:event.day,nowMs:feed.server_now_ms,ownedHeroes:['vale'],today:feed.today,yesterday:feed.yesterday,balances:state.balances},dispatch:(action:unknown)=>store.dispatch({type:'cabins',action})}})
 try{
  await w.get('[data-hero="vale"]').trigger('click')
  await w.findAll('.cabin-room button').find(b=>b.attributes('aria-label')==='Подарок, +3 доверия')!.trigger('click')
  await w.findAll('.trust-overlay button').find(b=>b.text().startsWith('Сладости'))!.trigger('click');await flushPromises()
  expect(store.view.state?.balances.credits).toBe(500);expect(logic.relationship(store.view.state!.cabins,'vale').trust).toBe(3)
  expect(w.text()).toContain('Не надо было. ...Положи сюда')
 }finally{w.unmount();store.stop()}
})

it('reports a readable resource reason and keeps cabin time out of the AFK clock',async()=>{
 setup(10*3600000);state.balances.credits=0
 const store=useGameStore();await store.start()
 try{
  expect(await store.dispatch(gift())).toBe(false)
  expect(store.view.actionError?.message).toBe('Не хватает ресурсов для покупки.')
  expect(mock.write).not.toHaveBeenCalled()
 }finally{store.stop()}
 setup(10*3600000);const next=useGameStore(createPinia());await next.start()
 try{
  const seen=state.lastSeenNowMs
  expect(await next.dispatch(gift())).toBe(true)
  expect(state.lastSeenNowMs).toBe(seen)
  mock.now+=3600000
  expect(await next.dispatch({type:'COLLECT_AFK'})).toBe(true)
  expect(next.view.state?.clockRollback).toBe(false)
  const pending=mock.persist.mock.calls.map(call=>call[0] as typeof record).find(r=>r?.pendingCommands[0]?.command.type==='cabins'&&!r.attempt)!
  expect(pending.pendingCommands[0]!.nowMs).toBe(feed.server_now_ms)
 }finally{next.stop()}
})
