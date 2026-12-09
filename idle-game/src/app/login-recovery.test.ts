import { afterEach,beforeEach,expect,it,vi } from 'vitest'
import { createPinia,setActivePinia } from 'pinia'
import { createInitialState } from '../meta'
const mock=vi.hoisted(()=>({session:vi.fn(),load:vi.fn(),feed:vi.fn(),write:vi.fn(),cache:vi.fn(),persist:vi.fn()}))
vi.mock('../infra',async original=>({
 ...await original<typeof import('../infra')>(),
 readSession:mock.session,onSessionChange:()=>()=>{},
 createSaveAdapter:()=>({load:mock.load,write:mock.write}),
 createFeedAdapter:()=>({load:mock.feed}),
 LocalCacheAdapter:class{load=mock.cache;save=mock.persist},
}))
import { useGameStore } from './store'
beforeEach(()=>{setActivePinia(createPinia());vi.clearAllMocks();history.replaceState({},'','/')})
afterEach(()=>vi.useRealTimers())
it('keeps a stalled check pending, then opens the late session without dropping its offline queue',async()=>{
 vi.useFakeTimers()
 let resolve!:(value:{user:{id:string}})=>void
 mock.session.mockReturnValue(new Promise(r=>{resolve=r}))
 const state=createInitialState(42,0)
 const record={snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,
  pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt:null}
 mock.cache.mockReturnValue(record)
 mock.load.mockRejectedValue(new Error('offline'))
 const store=useGameStore(),pending=store.start()
 await vi.advanceTimersByTimeAsync(5000)
 expect(store.authSlow).toBe(true)
 expect(store.auth).toBe('loading')
 expect(mock.persist).not.toHaveBeenCalled()
 resolve({user:{id:'fictional-owner'}})
 await pending
 expect(store.auth).toBe('signed-in')
 expect(store.view.pending).toBe(1)
 expect(store.view.state).toBeDefined()
 expect(record.pendingCommands).toHaveLength(1)
 expect(mock.write).not.toHaveBeenCalled()
 store.stop()
})
it('treats network failure as unknown and a confirmed null session as signed out on retry',async()=>{
 mock.session.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(null)
 const store=useGameStore()
 await store.start()
 expect(store.auth).toBe('error')
 expect(mock.persist).not.toHaveBeenCalled()
 await store.start()
 expect(store.auth).toBe('signed-out')
 expect(mock.persist).not.toHaveBeenCalled()
 store.stop()
})

const claimFeed=(done=false)=>({server_now_ms:0,
 today:{day:'1970-01-01',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:done},
 yesterday:{day:'1969-12-31',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}})
async function claimStore(){
 const state=createInitialState(42,0)
 mock.session.mockResolvedValue({user:{id:'fictional-claim-owner'}})
 mock.cache.mockReturnValue(null)
 mock.load.mockResolvedValue({version:1,schemaVersion:state.schemaVersion,state,claims:[]})
 mock.feed.mockResolvedValue(claimFeed())
 mock.write.mockResolvedValue(2)
 const store=useGameStore();await store.start();return store
}
it('waits for synchronization and claims from the refreshed feed',async()=>{
 const store=await claimStore()
 let release!:(feed:ReturnType<typeof claimFeed>)=>void,started!:()=>void
 const ready=new Promise<void>(r=>{started=r})
 mock.feed.mockImplementationOnce(()=>{started();return new Promise(r=>{release=r})})
 const syncing=store.sync();await ready
 const claiming=store.claim()
 expect(mock.write).not.toHaveBeenCalled()
 mock.feed.mockResolvedValue(claimFeed(true));release(claimFeed(true))
 await syncing;await claiming
 expect(mock.write).toHaveBeenCalledTimes(1)
 expect(mock.write.mock.calls[0]![0].claims.map((c:{key:string})=>c.key)).toEqual(['main-task:1970-01-01','chest-main-task:1970-01-01'])
 store.stop()
})
it('does not dispatch a delayed claim after the controller changes',async()=>{
 const store=await claimStore()
 let release!:(feed:ReturnType<typeof claimFeed>)=>void,started!:()=>void
 const ready=new Promise<void>(r=>{started=r})
 mock.feed.mockImplementationOnce(()=>{started();return new Promise(r=>{release=r})})
 const syncing=store.sync();await ready
 const claiming=store.claim();store.stop();release(claimFeed(true))
 await syncing;await claiming
 expect(mock.write).not.toHaveBeenCalled();expect(store.view.state).toBeNull()
})
it('keeps bark history with the controller and starts fresh for a new game session',async()=>{
 const store=await claimStore(),state=createInitialState(42,0)
 const cabins={...state.cabins,data:{...state.cabins.data,heroes:{vale:{trust:10,comfort:1,topics:[],failedTopics:{},chapters:[],clues:[],peekDay:null,arcs:{},flags:[],sceneDay:null}}}}
 const facts={serverDay:'1970-01-01',nowMs:0,ownedHeroes:['vale'],today:null,yesterday:null,balances:state.balances}
 const first=store.battleBark(cabins,facts,['vale'],87,true)
 expect(first).not.toBeNull()
 expect(store.battleBark(cabins,facts,['vale'],87,true)?.text).not.toBe(first!.text)
 store.stop();expect(store.battleBark(cabins,facts,['vale'],87,true)).toBeNull()
 await store.start()
 expect(store.battleBark(cabins,facts,['vale'],87,true)).toEqual(first)
 store.stop()
})
