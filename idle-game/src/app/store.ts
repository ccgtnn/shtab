import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { createFeedAdapter,createSaveAdapter,LocalCacheAdapter,readSession,onSessionChange,systemClock,eventAt,randomKey,randomSeed,Offline,loadGameProfile } from '../infra'
import { bonusBoardKey,createInitialState,createBattleBarkSession,type BattleBarkPicker,type BonusBoardCommand,type BonusBoardReward,type Command, type SaveState, type WireSaveState } from '../meta'
import { decodeCache, decodeState } from './save-codec'
import { SandboxSync, sandboxRequested } from './sandbox'
import type { GameDay } from '../core'
import { GameSync, type SyncView, type TowerBoardCommand, type TowerBattleSettlement } from './sync'

export const useGameStore = defineStore('cognitive-ship',()=>{
  const view = shallowRef<SyncView>({state:null,feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false})
  const successfulSyncs=ref(0)
  const serverOffsetMs=ref(0)
  const storyOwner=ref<string|null>(null)
  const auth = ref<'loading'|'signed-out'|'signed-in'|'error'>('loading')
  const sandbox=sandboxRequested(globalThis.location?.search??'')
  let controller: GameSync | SandboxSync | null = null, owner: string | null = null
  let barkSession:BattleBarkPicker|null=null
  const battleBark:BattleBarkPicker=(...args)=>barkSession?.(...args)??null
  let unsubscribe: (()=>void) | undefined
  let generation=0
  const authSlow=ref(false)
  let authTimer:ReturnType<typeof globalThis.setTimeout>|undefined
  function reset() {
    controller?.dispose(); controller=null;barkSession=null; owner=null;storyOwner.value=null;serverOffsetMs.value=0
    view.value={state:null,feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false}
  }
  async function connect(userId: string | null) {
    if (userId && userId===owner && controller) return
    reset()
    if (!userId) { auth.value='signed-out'; return }
    owner=userId; storyOwner.value=userId; auth.value='signed-in'
    const cache = new LocalCacheAdapter<SaveState,Command,WireSaveState>(localStorage,userId,decodeCache)
    controller = new GameSync({onSynced:()=>{successfulSyncs.value++},clock:systemClock,seed:randomSeed,key:randomKey,eventAt,
      feed:createFeedAdapter(userId),save:createSaveAdapter<SaveState,WireSaveState>(userId,decodeState),cache},next=>{
      if(next.feed&&next.feed!==view.value.feed)serverOffsetMs.value=next.feed.server_now_ms-systemClock.nowMs()
      view.value=next
      if (next.sessionLost) { reset(); auth.value='signed-out' }
    })
    barkSession=createBattleBarkSession()
    controller.hydrate()
    if (cache.recovered) view.value={...view.value,notice:'Повреждённый кэш восстановлен; неподтверждённые действия могли потеряться.'}
    if(sandbox) {
      const active=controller
      const snapshot=view.value.state??(await createSaveAdapter<SaveState,WireSaveState>(userId,decodeState).load()).state??createInitialState(randomSeed(),systemClock.nowMs())
      if(controller!==active||owner!==userId)return
      active.dispose()
      controller=new SandboxSync(snapshot,next=>{view.value=next})
      barkSession=createBattleBarkSession()
      return
    }
    await controller?.sync()
  }
  async function start() {
    const current=++generation
    authSlow.value=false
    globalThis.clearTimeout(authTimer)
    authTimer=globalThis.setTimeout(()=>{if(current===generation)authSlow.value=true},5000)
    try {
      const session=await readSession()
      if (current!==generation) return
      unsubscribe?.()
      unsubscribe=onSessionChange(userId=>{
        // Do not call Supabase while its auth callback holds the internal lock.
        queueMicrotask(()=>{ if (current===generation) void connect(userId) })
      })
      await connect(session?.user.id ?? null)
    } catch (error) {
      if (current!==generation) return
      auth.value=owner?'signed-in':'error'; view.value={...view.value,offline:error instanceof Offline,notice:'Не удалось проверить сессию Штаба.'}
    }finally{
      if(current===generation){authSlow.value=false;globalThis.clearTimeout(authTimer)}
    }
  }
  async function sync() {
    if (controller) await controller.sync()
    else await start()
  }
  async function dispatch(command:Command) {
    const c=controller
    if (!c) return false
    if (view.value.busy) await c.sync()
    if (controller!==c || !c.dispatch(command)) return false
    await c.sync()
    return controller===c
  }
  async function submitTowerBoard(command:TowerBoardCommand,day:GameDay):Promise<TowerBattleSettlement|null> {
    const c=controller
    if(c instanceof GameSync)return c.submitTowerBoard(command,day)
    return c?.dispatch(command,day)?view.value.state:null
  }
  async function submitBonusBoard(command:BonusBoardCommand):Promise<BonusBoardReward|null>{
    const c=controller
    if(c instanceof GameSync)return c.submitBonusBoard(command)
    if(!c?.dispatch(command))return null
    return view.value.state?.bonusBoards[bonusBoardKey(command.day,command.zone)]??null
  }
  async function claim() {
    const c=controller
    if (!c || c instanceof SandboxSync) return
    if(view.value.busy)await c.sync()
    if(controller!==c)return
    const feed=view.value.feed
    if(!feed)return
    for (const day of [feed.yesterday,feed.today]) c.dispatch({type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:feed.today.day,claimed:[]})
    await c.sync()
  }
  async function profile() {
    const userId=owner, c=controller
    if(!userId||!c||sandbox)return null
    try {
      const result=await loadGameProfile(userId)
      return controller===c&&owner===userId?result:null
    } catch { return null }
  }
  function setSandboxDay(day:string) {return controller instanceof SandboxSync?controller.setDay(day):false}
  function stop() { generation++; globalThis.clearTimeout(authTimer);unsubscribe?.(); unsubscribe=undefined; reset() }
  return { battleBark,successfulSyncs,sandbox,authSlow,storyOwner,setSandboxDay,view,auth,serverOffsetMs,start,sync,dispatch,submitTowerBoard,submitBonusBoard,claim,profile,stop }
})
