import type { Clock } from '../core'
import { afkStatus, economyConfig, sleepStreakReward, applyCommand, createInitialState, CURRENT_SCHEMA, type Command, type SaveState, type WireSaveState } from '../meta'
import { ClaimRejected, VersionConflict, Offline, FutureSchema, SessionChanged, type FeedAdapter, type SaveAdapter, type LocalCache, type GameFeed } from '../infra'
import { mergeClaims, replay, type GameRecord } from './replay'
import { decodeState } from './save-codec'
import { trainingClock } from './training/clock'
export interface SyncDeps {
  clock: Clock; seed: () => number; key: () => string; eventAt: (ms:number)=>string
  feed: FeedAdapter; save: SaveAdapter<SaveState,WireSaveState>; cache: LocalCache<SaveState,Command,WireSaveState>
}
export interface SyncView {
  state: SaveState | null; feed: GameFeed | null; pending: number; busy: boolean; offline: boolean
  notice: string; blocked: boolean; sessionLost: boolean
  rewardToast?: {key:string;message:string}
}
export class GameSync {
  private record: GameRecord | null = null
  private view: SyncView = {state:null,feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false}
  private running: Promise<void> | null = null
  private stopped = false
  private serverOffsetMs=0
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
  private render() {
    if (!this.record) return
    const r = this.record
    // During an uncertain write, display the exact persisted attempt plus any suffix.
    const state = r.attempt
      ? replay({...r,snapshot:{version:r.snapshot.version,schemaVersion:CURRENT_SCHEMA,state:decodeState(r.attempt.payload.state,r.attempt.payload.schema_version),claims:mergeClaims(r.snapshot.claims,r.attempt.payload.claims)},pendingCommands:r.pendingCommands.slice(r.attempt.count),attempt:null},null).state
      : replay(r,null).state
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
  dispatch(command: Command): boolean {
    if (this.stopped || this.view.busy || this.view.blocked || !this.record || !this.view.state) return false
    const nowMs = this.deps.clock.nowMs()
    const currentDay=trainingClock(nowMs,this.serverOffsetMs,this.view.feed).day
    const result = applyCommand(this.view.state,command,nowMs,undefined,currentDay)
    if (!result.ok) { this.update({notice:'Действие недоступно: '+result.error}); return false }
    if (command.type === 'CLAIM_SHTAB_DAY' && !result.value.claims.length) return false
    if ((command.type === 'RECORD_PRACTICE'||command.type==='TRAINING_ROUND') && command.round.interrupted) return false
    try {
      this.persist({...this.record,pendingCommands:[...this.record.pendingCommands,{command,nowMs,currentDay}]})
      return true
    } catch { this.update({notice:'Не удалось записать действие на устройство.'}); return false }
  }
  sync(): Promise<void> {
    if (this.stopped || this.view.blocked) return Promise.resolve()
    if (this.running) return this.running
    this.update({busy:true,offline:false})
    this.running = this.run().catch(error => this.report(error)).finally(()=>{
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
    this.persist({...record,pendingCommands:result.kept})
    this.update({feed,...(result.dropped ? {notice:'Некоторые действия больше недоступны и отменены.'} : {})})
  }
  private async send(count: number) {
    const r = this.record
    if (!r || !count || this.stopped) return
    if (!r.attempt) {
      const result = replay(r,null,count)
      if (result.kept.length !== count) {
        this.persist({...r,pendingCommands:[...result.kept,...r.pendingCommands.slice(count)]})
        if (!result.kept.length) return
        count = result.kept.length
      }
      const base = this.record!
      this.persist({...base,attempt:{key:this.deps.key(),eventAt:this.deps.eventAt(this.deps.clock.nowMs()),count,
        payload:{expected_version:base.snapshot.version,schema_version:CURRENT_SCHEMA,state:result.state,claims:result.claims,sessions:result.sessions,status:afkStatus(result.state,economyConfig)}}})
    }
    const attempt = this.record!.attempt!
    const version = await this.deps.save.write(attempt.payload,attempt.key,attempt.eventAt)
    if (this.stopped) return
    if (version !== attempt.payload.expected_version+1) throw new Error('Invalid commit acknowledgement')
    const current = this.record!
    this.persist({...current,snapshot:{version,schemaVersion:CURRENT_SCHEMA,state:decodeState(attempt.payload.state,attempt.payload.schema_version),claims:mergeClaims(current.snapshot.claims,attempt.payload.claims)},
      pendingCommands:current.pendingCommands.slice(attempt.count),attempt:null})
    // Only show a reward after the exact claim has been acknowledged by the server.
    const sleepClaim=attempt.payload.claims.find(c=>c.key==='sleep-streak:'+c.day)
    if(sleepClaim){
      const command=current.pendingCommands.slice(0,attempt.count).map(p=>p.command).find(c=>c.type==='CLAIM_SHTAB_DAY'&&c.day===sleepClaim.day)
      if(command?.type==='CLAIM_SHTAB_DAY'){
        const streak=command.feedDay.sleep_streak??0,bonus=sleepStreakReward(streak,economyConfig)
        if(bonus)this.update({rewardToast:{key:sleepClaim.key,message:'Идеальный сон '+streak+' дней подряд: +'+bonus+' 💎'}})
      }
    }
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
