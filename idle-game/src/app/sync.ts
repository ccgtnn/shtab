import { actionErrorMessage } from './action-errors'
import { claimToast } from './claim-toast'
import { gameDayKeyFallback,type Clock,type GameDay } from '../core'
import { commandNeedsFeed,cabinsErrorMessage,afkStatus,isSafeCommand,safeFeedSnapshot,sameSafe, economyConfig, applyCommand, bonusBoardKey, createInitialState, CURRENT_SCHEMA, type BonusBoardCommand,type BonusBoardReward,type Command, type SaveState, type WireSaveState,type TowerMatch3Move } from '../meta'
import { ClaimRejected, VersionConflict, Offline, FutureSchema, SessionChanged, type FeedAdapter, type SaveAdapter, type LocalCache, type GameFeed } from '../infra'
import { mergeClaims, replay, type GameRecord } from './replay'
import { decodeState } from './save-codec'
import { trainingClock } from './training/clock'
export type TowerBoardCommand = {type:'tower-battle';floor:number;moves:TowerMatch3Move[]}
export type TowerBattleSettlement = Pick<SaveState,'lastBattle'|'equipment'|'towerFloor'|'towerConsolationsToday'>
export interface SyncDeps {
  onSynced?: () => void
  clock: Clock; seed: () => number; key: () => string; eventAt: (ms:number)=>string
  feed: FeedAdapter; save: SaveAdapter<SaveState,WireSaveState>; cache: LocalCache<SaveState,Command,WireSaveState>
}
export interface SyncView {
  state: SaveState | null; feed: GameFeed | null; pending: number; busy: boolean; offline: boolean
  notice: string; blocked: boolean; sessionLost: boolean
  sandboxDay?:string
  actionError?:{sequence:number;message:string}
  rewardToast?: {key:string;message:string}
}
export class GameSync {
  private record: GameRecord | null = null
  private view: SyncView = {state:null,feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false}
  private running: Promise<void> | null = null
  private stopped = false
  private serverOffsetMs=0
  private towerSettlements = new WeakMap<Command,TowerBattleSettlement>()
  private bonusSettlements = new WeakMap<Command,BonusBoardReward>()
  constructor(private deps: SyncDeps, private publish: (view: SyncView)=>void) {}
  private update(patch: Partial<SyncView>) {
    this.view = {...this.view,...patch}
    if (!this.stopped) this.publish({...this.view})
  }
  private report(error: unknown) {
    if (error instanceof Offline) this.update({offline:true})
    else if (error instanceof SessionChanged) this.update({sessionLost:true,blocked:true,state:null,feed:null})
    else if (error instanceof FutureSchema) this.update({blocked:true,notice:'Сохранение создано новой версией игры. Обновите приложение.'})
    else this.update({notice:'Не удалось синхронизировать. Записи сохранены, повторите позже.'})
  }
  private persist(record: GameRecord) {
    this.deps.cache.save(record)
    this.record = record
    this.render()
  }
  private replayWithFacts(record:GameRecord,count=record.pendingCommands.length){
    // Feed-dependent commands require server facts during render and send as well.
    const needsFeed=record.pendingCommands.slice(0,count).some(p=>commandNeedsFeed(p.command))
    return replay(record,needsFeed?this.view.feed:null,count)
  }
  private render() {
    if (!this.record) return
    const r = this.record
    // During an uncertain write, display the exact persisted attempt plus any suffix.
    const state = r.attempt
      ? this.replayWithFacts({...r,snapshot:{version:r.snapshot.version,schemaVersion:CURRENT_SCHEMA,state:decodeState(r.attempt.payload.state,r.attempt.payload.schema_version),claims:mergeClaims(r.snapshot.claims,r.attempt.payload.claims)},pendingCommands:r.pendingCommands.slice(r.attempt.count),attempt:null}).state
      : this.replayWithFacts(r).state
    this.update({state,pending:r.pendingCommands.length})
  }
  hydrate() {
    if (this.stopped) return
    try {
      this.record = this.deps.cache.load()
      if (this.record) this.render()
    } catch (error) { this.report(error) }
  }
  dispose() { this.stopped = true }
  dispatch(command: Command, bonusDay?:GameDay): boolean {
    if (this.stopped || this.view.busy || this.view.blocked || !this.record || !this.view.state) return false
    if(isSafeCommand(command)){
      if(!this.view.feed)return false
      command={...command,feed:safeFeedSnapshot(this.view.feed)}
      if(command.type==='safe-deposit'||command.type==='safe-withdraw')command={...command,expectedPrincipal:command.expectedPrincipal??this.view.state.safe.principal}
      if(command.type==='safe-collect')command={...command,expectedReady:command.expectedReady??this.view.state.safe.ready}
    }
    const localMs=this.deps.clock.nowMs(),clock=trainingClock(localMs,this.serverOffsetMs,this.view.feed)
    // Persist the corrected cabin timestamp once. Replay reuses it without adding
    // a new offset, and old uncertain payloads remain untouched.
    const nowMs=command.type==='cabins'?clock.correctedNowMs:localMs
    const currentDay=clock.day
    const result = applyCommand(this.view.state,command,nowMs,undefined,currentDay,false,bonusDay,this.view.feed?{serverDay:this.view.feed.today.day,today:{...this.view.feed.today},yesterday:{...this.view.feed.yesterday}}:undefined)
    if (!result.ok) {
      const message=command.type==='cabins'?cabinsErrorMessage(result.error)
        :command.type==='tree-light'?'Не удалось зажечь огоньки. Проверьте связь со Штабом и новые начисления за 18–31 декабря.'
        :actionErrorMessage(result.error)
      this.update({actionError:{sequence:(this.view.actionError?.sequence??0)+1,message}})
      return false
    }
    if(command.type==='safe-settle'&&sameSafe(this.view.state.safe,result.value.state.safe))return false
    if (command.type === 'CLAIM_SHTAB_DAY' && !result.value.claims.length) return false
    if ((command.type === 'RECORD_PRACTICE'||command.type==='TRAINING_ROUND') && command.round.interrupted) return false
    try {
      this.persist({...this.record,pendingCommands:[...this.record.pendingCommands,{command,nowMs,currentDay:bonusDay??currentDay}]})
      return true
    } catch { this.update({notice:'Не удалось записать действие на устройство.'}); return false }
  }
  private async submitBoard<T>(command:Command,settlements:WeakMap<Command,T>,day?:GameDay):Promise<T|null>{
    if(this.running)await this.running
    if(this.stopped)return null
    const acknowledged=settlements.get(command)
    if(acknowledged)return acknowledged
    // Retry through the same queue and idempotency key after an unknown write outcome.
    if(!this.record?.pendingCommands.some(p=>p.command===command)&&!this.dispatch(command,day))return null
    await this.sync()
    return this.stopped?null:settlements.get(command)??null
  }
  submitTowerBoard(command:TowerBoardCommand,day:GameDay){
    return this.submitBoard(command,this.towerSettlements,day)
  }
  submitBonusBoard(command:BonusBoardCommand){
    return this.submitBoard(command,this.bonusSettlements)
  }
  sync(): Promise<void> {
    if (this.stopped || this.view.blocked) return Promise.resolve()
    if (this.running) return this.running
    this.update({busy:true,offline:false})
    this.running = this.run().then(()=>{if(!this.stopped)this.deps.onSynced?.()}).catch(error => this.report(error)).finally(()=>{
      this.running=null; this.update({busy:false})
    })
    return this.running
  }
  private async refresh() {
    const snapshot = await this.deps.save.load()
    if (this.stopped) return
    const feed = await this.deps.feed.load()
    if (this.stopped) return
    this.serverOffsetMs=feed.server_now_ms-this.deps.clock.nowMs()
    const initial = this.record?.initial ?? createInitialState(this.deps.seed(),this.deps.clock.nowMs())
    const record: GameRecord = {snapshot:{...snapshot,schemaVersion:snapshot.state?CURRENT_SCHEMA:null},initial,pendingCommands:this.record?.pendingCommands ?? [],attempt:null}
    const result = replay(record,feed)
    this.update({feed,...(result.dropped ? {notice:'Некоторые действия больше недоступны и отменены.'} : {})})
    this.persist({...record,pendingCommands:result.kept})
  }
  private async send(count: number) {
    const r = this.record
    if (!r || !count || this.stopped) return
    if (!r.attempt) {
      const result = this.replayWithFacts(r,count)
      if (result.kept.length !== count) {
        this.persist({...r,pendingCommands:[...result.kept,...r.pendingCommands.slice(count)]})
        if (!result.kept.length) return
        count = result.kept.length
      }
      const base = this.record!
      this.persist({...base,attempt:{key:this.deps.key(),eventAt:this.deps.eventAt(this.deps.clock.nowMs()),count,
        payload:{sleep_rules_version:2,expected_version:base.snapshot.version,schema_version:CURRENT_SCHEMA,state:result.state,claims:result.claims,sessions:result.sessions,status:afkStatus(result.state,economyConfig)}}})
    }
    const attempt = this.record!.attempt!
    const version = await this.deps.save.write(attempt.payload,attempt.key,attempt.eventAt)
    if (this.stopped) return
    if (version !== attempt.payload.expected_version+1) throw new Error('Invalid commit acknowledgement')
    const current = this.record!
    const acknowledgedState=decodeState(attempt.payload.state,attempt.payload.schema_version)
    const commands=current.pendingCommands.slice(0,attempt.count).map(p=>p.command)
    const settlements: [Command,TowerBattleSettlement][]=[]
    for(const [index,command] of commands.entries()){
      if(command.type!=='tower-battle'||command.moves===undefined)continue
      const state=index===commands.length-1?acknowledgedState:this.replayWithFacts(current,index+1).state
      settlements.push([command,{lastBattle:state.lastBattle,equipment:state.equipment,towerFloor:state.towerFloor,towerConsolationsToday:state.towerConsolationsToday}])
    }
    this.persist({...current,snapshot:{version,schemaVersion:CURRENT_SCHEMA,state:acknowledgedState,claims:mergeClaims(current.snapshot.claims,attempt.payload.claims)},
      pendingCommands:current.pendingCommands.slice(attempt.count),attempt:null})
    for(const [command,settlement] of settlements)this.towerSettlements.set(command,settlement)
    for(const command of commands){
      if(command.type!=='bonus-board')continue
      const reward=acknowledgedState.bonusBoards[bonusBoardKey(command.day,command.zone)]
      if(reward)this.bonusSettlements.set(command,reward)
    }
    const sourceToday=this.view.feed?.today.day??gameDayKeyFallback(this.deps.clock.nowMs())
    const message=claimToast(acknowledgedState,attempt.payload.claims,commands,sourceToday,attempt.payload.schema_version,[...current.snapshot.claims,...Object.entries((current.snapshot.state??current.initial).localClaims).map(([key,ratio])=>({key,ratio}))])
    if(message)this.update({rewardToast:{key:attempt.key,message}})
  }
  private async rebase() {
    // Called only after an explicit transactional rejection, never an ambiguous network failure.
    if (this.record?.attempt) this.persist({...this.record,attempt:null})
    await this.refresh()
  }
  private async run() {
    try {
      if (this.record?.attempt) await this.send(this.record.attempt.count)
      await this.refresh()
      if (this.record?.pendingCommands.length) await this.send(this.record.pendingCommands.length)
    } catch (error) {
      if (this.stopped) return
      if (!(error instanceof VersionConflict || error instanceof ClaimRejected)) throw error
      await this.rebase()
      try {
        if (this.record?.pendingCommands.length) await this.send(this.record.pendingCommands.length)
      } catch (retry) {
        if (!(retry instanceof ClaimRejected)) throw retry
        await this.rebase()
        // The RPC does not identify a failing claim. Isolate by committing one command at a time.
        while (!this.stopped && this.record?.pendingCommands.length) {
          try { await this.send(1) }
          catch (single) {
            if (!(single instanceof ClaimRejected)) throw single
            const r = this.record!
            this.persist({...r,attempt:null,pendingCommands:r.pendingCommands.slice(1)})
            this.update({notice:'Одна награда отклонена сервером. Остальные действия сохранены.'})
            await this.refresh()
          }
        }
      }
    }
  }
}
