import { expect,it,vi } from 'vitest'
import { createPinia,setActivePinia } from 'pinia'
import { SandboxSync,sandboxRequested } from './sandbox'
import { createInitialState,applyCommand,type SaveState } from '../meta'
import { towerTestState,towerTestMoves } from '../../tools/tower-test-fixture'
const mocks=vi.hoisted(()=>({write:vi.fn(),cacheSave:vi.fn(),feedLoad:vi.fn(),load:vi.fn(),cacheLoad:vi.fn()}))
vi.mock('../infra',async original=>{
  const actual=await original<typeof import('../infra')>()
  return {...actual,readSession:async()=>({user:{id:'sandbox-owner'}}),onSessionChange:()=>()=>{},
    createSaveAdapter:()=>({load:mocks.load,write:mocks.write}),
    createFeedAdapter:()=>({load:mocks.feedLoad}),
    LocalCacheAdapter:class {load=mocks.cacheLoad;save=mocks.cacheSave}}
})
import { useGameStore } from './store'
it('activates only for sandbox=1 and isolates deep copies',()=>{
  expect(sandboxRequested('?sandbox=1')).toBe(true)
  expect(sandboxRequested('?sandbox=0')).toBe(false)
  const state=createInitialState(42,0)
  let copy:SaveState|null=null
  const sandbox=new SandboxSync(state,v=>{copy=v.state},()=>0)
  sandbox.dispatch({type:'sandbox-resources'})
  expect(state.balances.essence).toBe(0)
  expect(copy!.balances.essence).toBe(100000)
  expect(applyCommand(state,{type:'sandbox-resources'},0).ok).toBe(false)
})
it('store replaces persistence and synchronization, including claims and periodic sync',async()=>{
  history.replaceState({},'', '/?sandbox=1')
  const state=createInitialState(42,0)
  mocks.cacheLoad.mockReturnValue({snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[],attempt:null})
  setActivePinia(createPinia())
  const store=useGameStore()
  await store.start()
  await store.dispatch({type:'sandbox-chapter',chapter:55})
  await store.dispatch({type:'sandbox-resources'})
  await store.dispatch({type:'sandbox-equipment'})
  await store.sync();await store.claim()
  expect(store.view.state?.maxReachedChapter).toBe(56)
  expect(store.view.state?.equipment.items).toHaveLength(20)
  expect(mocks.write).not.toHaveBeenCalled()
  expect(mocks.cacheSave).not.toHaveBeenCalled()
  expect(mocks.feedLoad).not.toHaveBeenCalled()
  expect(mocks.load).not.toHaveBeenCalled()
  expect(state.maxReachedChapter).toBe(1)
  store.stop()
  history.replaceState({},'','/')
})

it('rejects date overrides in the normal store controller',async()=>{
 history.replaceState({},'','/')
 const state=createInitialState(42,0)
 const blank={day:'2026-12-07',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 mocks.cacheLoad.mockReturnValue({snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[],attempt:null})
 mocks.load.mockResolvedValue({version:1,schemaVersion:state.schemaVersion,state,claims:[]})
 mocks.feedLoad.mockResolvedValue({server_now_ms:0,today:blank,yesterday:{...blank,day:'2026-12-06'}})
 setActivePinia(createPinia())
 const store=useGameStore()
 await store.start()
 expect(store.sandbox).toBe(false)
 expect(store.setSandboxDay('2026-12-18')).toBe(false)
 expect(store.view.sandboxDay).toBeUndefined()
 expect(store.view.state?.adventClaimed).toEqual({})
 store.stop()
})

it('plays a tower board in sandbox and keeps the entire result in memory',async()=>{
  history.replaceState({},'','/?sandbox=1')
  const state=towerTestState(35)
  mocks.cacheLoad.mockReturnValue({snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[],attempt:null})
  setActivePinia(createPinia())
  const store=useGameStore()
  await store.start()
  const command={type:'tower-battle' as const,floor:1,moves:towerTestMoves()}
  const result=await store.submitTowerBoard(command,'2026-12-07')
  expect(result?.lastBattle?.winner).toBe('A')
  expect(result?.lastBattle?.boardEffects?.length).toBeGreaterThan(0)
  expect(store.view.state?.towerFloor).toBe(1)
  expect(state.towerFloor).toBe(0)
  expect(mocks.write).not.toHaveBeenCalled()
  expect(mocks.cacheSave).not.toHaveBeenCalled()
  expect(mocks.feedLoad).not.toHaveBeenCalled()
  store.stop()
  history.replaceState({},'','/')
})

it('opens the bonus board without training in sandbox and keeps its result in memory',async()=>{
  history.replaceState({},'','/?sandbox=1')
  const state=createInitialState(42,0)
  mocks.cacheLoad.mockReturnValue({snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[],attempt:null})
  setActivePinia(createPinia())
  const store=useGameStore()
  await store.start()
  const day='2026-12-07'
  expect(store.setSandboxDay(day)).toBe(true)
  const command={type:'bonus-board' as const,day,zone:'morning' as const,moves:[]}
  expect(await store.submitBonusBoard(command)).toMatchObject({crystals:0})
  expect(await store.submitBonusBoard(command)).toBeNull()
  expect(store.view.state?.bonusBoards[day+':morning']).toBeDefined()
  expect(state.bonusBoards).toEqual({})
  expect(mocks.write).not.toHaveBeenCalled()
  expect(mocks.cacheSave).not.toHaveBeenCalled()
  store.stop()
  history.replaceState({},'','/')
})
