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
