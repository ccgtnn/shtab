import { expect, it, vi } from 'vitest'
import { CURRENT_SCHEMA,applyCommand,afkStatus,economyConfig,createInitialState, type Command, type SaveState, type WireSaveState } from '../meta'
import { VersionConflict, ClaimRejected, Offline, rpcError, type GameFeed, type ServerSnapshot, type CacheRecord, type CommitPayload } from '../infra'
import { GameSync, type SyncView } from './sync'
import { replay } from './replay'
import { decodeState, decodeCache } from './save-codec'
import { towerTestState,towerTestMoves } from '../../tools/tower-test-fixture'
const now=86_400_000, today='1970-01-02', yesterday='1970-01-01'
const blank=(day:string)=>({day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false})
const feed:GameFeed={server_now_ms:now,today:{...blank(today),main_task_done:true},yesterday:blank(yesterday)}
const claim:Command={type:'CLAIM_SHTAB_DAY',day:today,feedDay:feed.today,serverToday:today,claimed:[]}
const initial=createInitialState(42,0)
const snapshot=(version=1,state=initial):ServerSnapshot<SaveState>=>({version,schemaVersion:CURRENT_SCHEMA,state,claims:[]})
function harness() {
  let cached:CacheRecord<SaveState,Command,WireSaveState>|null=null, current=snapshot(), view!:SyncView, id=0
  const load=vi.fn(async()=>current)
  const write=vi.fn(async(payload:CommitPayload<WireSaveState>,_key:string,_at:string)=>{
    void _key; void _at
    current={version:payload.expected_version+1,schemaVersion:CURRENT_SCHEMA,state:decodeState(payload.state,payload.schema_version),claims:payload.claims.map(c=>({key:c.key,ratio:c.ratio??null}))}
    return current.version
  })
  const cache={load:()=>cached,save:(record:CacheRecord<SaveState,Command,WireSaveState>)=>{cached=JSON.parse(JSON.stringify(record)) as CacheRecord<SaveState,Command,WireSaveState>}}
  const deps={clock:{nowMs:()=>now},seed:()=>42,key:()=>`00000000-0000-4000-8000-${String(++id).padStart(12,'0')}`,eventAt:()=> '1970-01-02T00:00:00.000Z',
    feed:{load:vi.fn(async()=>feed)},save:{load,write},cache}
  const make=()=>new GameSync(deps,v=>{view=v})
  return {make,load,write,cache,feedLoad:deps.feed.load,get view(){return view},setCurrent:(s:ServerSnapshot<SaveState>)=>{current=s}}
}
it('rebases commands once after VersionConflict',async()=>{
  const h=harness(), s=h.make();s.hydrate();await s.sync()
  expect(s.dispatch({type:'COLLECT_AFK'})).toBe(true)
  h.write.mockImplementationOnce(async()=>{
    h.setCurrent(snapshot(2,{...initial,balances:{...initial.balances,credits:100}}))
    throw new VersionConflict()
  })
  await s.sync()
  expect(h.write).toHaveBeenCalledTimes(2)
  expect(h.write.mock.calls[1]?.[0].expected_version).toBe(2)
  expect(h.view.state?.balances.credits).toBe(580)
  expect(h.view.pending).toBe(0)
})
it('replays a rejected claim against the already issued server claim',async()=>{
  const h=harness(),s=h.make();await s.sync();s.dispatch(claim)
  h.write.mockImplementationOnce(async()=>{
    h.setCurrent({...snapshot(2),claims:[{key:'main-task:'+today,ratio:null},{key:'chest-main-task:'+today,ratio:null}]})
    throw new ClaimRejected()
  })
  await s.sync()
  expect(h.write).toHaveBeenCalledTimes(1)
  expect(h.view.pending).toBe(0)
  expect(h.view.state?.balances.credits).toBe(0)
})
it('isolates a repeatedly rejected claim without dropping the adjacent AFK command',async()=>{
  const h=harness(),s=h.make();await s.sync();s.dispatch(claim);s.dispatch({type:'COLLECT_AFK'})
  h.write.mockImplementationOnce(async()=>{throw new ClaimRejected()})
    .mockImplementationOnce(async()=>{throw new ClaimRejected()})
    .mockImplementationOnce(async()=>{throw new ClaimRejected()})
  await s.sync()
  expect(h.write).toHaveBeenCalledTimes(4)
  expect(h.write.mock.calls[3]?.[0].claims).toEqual([])
  expect(h.view.pending).toBe(0)
  expect(h.view.state?.balances.credits).toBe(480)
  expect(h.view.notice).toContain('отклонена')
})
it('persists an offline queue and retries the same payload/key/eventAt after restart',async()=>{
  const h=harness(),s=h.make();await s.sync();s.dispatch(claim)
  h.write.mockRejectedValueOnce(new Offline())
  await s.sync()
  expect(h.view.offline).toBe(true)
  expect(h.cache.load()?.pendingCommands).toHaveLength(1)
  const attempt=h.cache.load()?.attempt
  expect(attempt?.key).toBeTruthy()
  expect(attempt?.payload.sleep_rules_version).toBe(2)
  expect(attempt?.payload.status).toEqual(afkStatus(h.view.state!,economyConfig))
  expect(decodeCache(JSON.parse(JSON.stringify(h.cache.load()))).attempt).toEqual(attempt)
  s.dispose()
  const restored=h.make();restored.hydrate()
  expect(h.view.pending).toBe(1)
  await restored.sync()
  expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
  expect(h.view.pending).toBe(0)
  expect(h.cache.load()?.attempt).toBeNull()
})
it('offline before any send keeps the command, later sync sends it',async()=>{
  const h=harness(),s=h.make();await s.sync();s.dispatch({type:'COLLECT_AFK'})
  h.load.mockRejectedValueOnce(new Offline());await s.sync()
  expect(h.cache.load()?.pendingCommands).toHaveLength(1)
  expect(h.write).not.toHaveBeenCalled()
  await s.sync()
  expect(h.write).toHaveBeenCalledTimes(1)
  expect(h.view.pending).toBe(0)
})

it('retries an old v1 uncertain attempt without changing its wire payload, then writes the current schema',async()=>{
  const h=harness()
  const {safe,factionChest,bonusBoards,towerConsolationsToday,adventClaimed,afkStoredHours,inventory,inventorySerial,inventoryGifts,towerFloor,towerWinsToday,towerDay,resonanceLevel,brain,training,zoneCounts,heroes,squad,shards,lastHeroResetDay,summonPity,wishlist,starterSummonUsed,summonRng,lastSummon,campaign,campaignRng,freeSummons,lastBattle,neurosync,chest,equipment,lastDailyLogin,...rest}=initial
  void resonanceLevel;void neurosync;void equipment;void lastDailyLogin;void chest
  void campaign;void campaignRng;void freeSummons;void lastBattle
  void summonPity;void wishlist;void starterSummonUsed;void summonRng;void lastSummon
  void heroes;void squad;void shards;void lastHeroResetDay
  void safe;void factionChest;void bonusBoards;void towerConsolationsToday;void adventClaimed;void afkStoredHours;
  void inventory;void inventorySerial;void inventoryGifts;
  void towerFloor;void towerWinsToday;void towerDay
  void brain;void training;void zoneCounts
  const old={...rest,schemaVersion:1 as const}
  const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-02T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:1,state:old,claims:[],sessions:[]}}
  h.cache.save(decodeCache({snapshot:{version:1,schemaVersion:1,state:old,claims:[]},initial:old,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:now}],attempt}))
  const s=h.make();s.hydrate();await s.sync()
  expect(h.write.mock.calls[0]).toEqual([attempt.payload,attempt.key,attempt.eventAt])
  expect(h.view.state?.schemaVersion).toBe(CURRENT_SCHEMA)
  expect(h.view.pending).toBe(0)
  expect(s.dispatch({type:'RECORD_PRACTICE',day:today,game:'stroop',round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:false}})).toBe(true)
  await s.sync()
  expect(h.write.mock.calls[1]?.[0].schema_version).toBe(CURRENT_SCHEMA)
  expect(h.write.mock.calls[1]?.[0].sessions).toHaveLength(1)
})

it('rebases a pre-weighting pending claim against the new weighted feed',async()=>{
  const h=harness()
  const legacy={...blank(today),habits_done:1,habits_total:3,main_task_done:true}
  const {habits_points_done,habits_points_total,...feedDay}=legacy
  void habits_points_done;void habits_points_total
  h.cache.save(decodeCache({snapshot:snapshot(),initial,pendingCommands:[{command:{type:'CLAIM_SHTAB_DAY',day:today,feedDay,serverToday:today,claimed:[]},nowMs:now}],attempt:null}))
  const s=h.make();s.hydrate()
  expect(h.view.pending).toBe(1)
  await s.sync()
  expect(h.view.pending).toBe(0)
  expect(h.write.mock.calls[0]?.[0].claims).toEqual([{key:'main-task:'+today,day:today},{key:'chest-main-task:'+today,day:today}])
})

it('includes AFK status after collection and after rebase',async()=>{
  const h=harness(),s=h.make();await s.sync()
  expect(s.dispatch({type:'COLLECT_AFK'})).toBe(true)
  h.write.mockImplementationOnce(async()=>{h.setCurrent(snapshot(2));throw new VersionConflict()})
  await s.sync()
  expect(h.write.mock.calls[1]?.[0].status).toEqual({afk_settled_at_ms:now,afk_full_at_ms:now+12*3600000})
  expect(h.cache.load()?.attempt).toBeNull()
})

it('preserves a queued training started before Hidden Rule was added',async()=>{
  const h=harness()
  h.cache.save(decodeCache({snapshot:snapshot(),initial,pendingCommands:[{command:{type:'START_TRAINING',id:'legacy',day:today,correctedNowMs:now,attempt:1},nowMs:now}],attempt:null}))
  const s=h.make();s.hydrate();await s.sync()
  expect(h.view.state?.training?.games).toHaveLength(4)
  expect(new Set(h.view.state?.training?.games)).toEqual(new Set(['stroop','memory','nback']))
})

it('restarts an uncertain starter summon with identical RNG, cards and wire payload',async()=>{
  const h=harness(),s=h.make();await s.sync()
  expect(s.dispatch({type:'summon-starter'})).toBe(true)
  const optimistic=h.view.state!
  h.write.mockRejectedValueOnce(new Offline())
  await s.sync()
  const attempt=h.cache.load()?.attempt
  expect(attempt?.payload.state).toEqual(optimistic)
  s.dispose()
  const restored=h.make();restored.hydrate()
  expect(h.view.state?.lastSummon).toEqual(optimistic.lastSummon)
  expect(h.view.state?.summonRng).toBe(optimistic.summonRng)
  await restored.sync()
  expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
  expect(h.view.state?.lastSummon).toEqual(optimistic.lastSummon)
  expect(h.view.state?.starterSummonUsed).toBe(true)
  expect(restored.dispatch({type:'summon-starter'})).toBe(false)
})

it('restarts uncertain battle result without rolling or rewarding again',async()=>{
  const h=harness(),s=h.make();await s.sync()
  const state=createInitialState(42,0)
  state.heroes.seira={level:35,stars:1,breakthroughs:[10,20,30],invested:{credits:0,heroXp:0,essence:0}}
  state.squad=['seira',null,null,null,null]
  h.setCurrent(snapshot(2,state));await s.sync()
  const command={type:'battle-resolve',chapter:1,stage:1,seed:state.campaignRng} as const
  expect(s.dispatch(command)).toBe(true)
  const optimistic=h.view.state!
  expect(optimistic.lastBattle?.winner).toBe('A')
  h.write.mockRejectedValueOnce(new Offline());await s.sync()
  const attempt=h.cache.load()?.attempt
  expect(attempt?.payload.state).toEqual(optimistic)
  s.dispose();const restored=h.make();restored.hydrate()
  expect(h.view.state?.lastBattle).toEqual(optimistic.lastBattle)
  await restored.sync()
  expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
  expect(h.view.state?.balances).toEqual(optimistic.balances)
  expect(restored.dispatch(command)).toBe(false)
})

it('preserves the bonus for queued battle after midnight, even with an earlier unrelated action',()=>{
  const state=createInitialState(42,0)
  state.neurosync={day:today,bestQ:.8}
  state.heroes.seira={level:35,stars:1,breakthroughs:[10,20,30],invested:{credits:0,heroXp:0,essence:0}}
  state.squad=['seira',null,null,null,null]
  const nextDay='1970-01-03'
  const record=decodeCache({snapshot:snapshot(1,state),initial:state,pendingCommands:[
    {command:{type:'COLLECT_AFK'},nowMs:now,currentDay:today},
    {command:{type:'battle-resolve',chapter:1,stage:1,seed:state.campaignRng},nowMs:now,currentDay:today}
  ],attempt:null})
  const offline=replay(record,null)
  const online=replay(record,{server_now_ms:now+86400000,today:blank(nextDay),yesterday:blank(today)})
  expect(online.state.lastBattle?.neuroSync).toBeCloseTo(1.12)
  expect(online.state.lastBattle).toEqual(offline.state.lastBattle)
  expect(online.kept.map(p=>p.currentDay)).toEqual([today,today])
})

it('retries a completed tower board with the same payload and idempotency key, then returns its receipt once',async()=>{
  const h=harness(),sync=h.make()
  h.setCurrent(snapshot(1,towerTestState(35)))
  await sync.sync()
  const command={type:'tower-battle' as const,floor:1,moves:towerTestMoves()}
  h.write.mockRejectedValueOnce(new Offline())
  expect(await sync.submitTowerBoard(command,today)).toBeNull()
  expect(h.view.pending).toBe(1)
  const receipt=await sync.submitTowerBoard(command,today)
  expect(h.write).toHaveBeenCalledTimes(2)
  expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
  expect(receipt?.lastBattle).toEqual(h.view.state?.lastBattle)
  expect(receipt?.lastBattle?.winner).toBe('A')
  expect(h.view.state?.towerWinsToday).toBe(1)
  expect(h.view.pending).toBe(0)
  expect(await sync.submitTowerBoard(command,today)).toEqual(receipt)
  expect(h.write).toHaveBeenCalledTimes(2)
})

it('reuses the bonus-board commit after an uncertain write and consumes the zone once',async()=>{
  const h=harness(),sync=h.make()
  const state=createInitialState(42,now)
  state.localClaims['training-morning:'+today]=1
  h.setCurrent(snapshot(1,state))
  await sync.sync()
  const command={type:'bonus-board' as const,day:today,zone:'morning' as const,moves:[]}
  h.write.mockRejectedValueOnce(new Offline())
  expect(await sync.submitBonusBoard(command)).toBeNull()
  expect(await sync.submitBonusBoard(command)).toEqual({credits:0,heroXp:0,essence:0,crystals:0,equipXp:0})
  expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
  expect(await sync.submitBonusBoard({...command})).toBeNull()
  expect(h.write).toHaveBeenCalledTimes(2)
})

it('does not add the wake-rule marker to a restored legacy in-flight payload',async()=>{
  const h=harness(),s=h.make();await s.sync();s.dispatch(claim)
  h.write.mockRejectedValueOnce(new Offline())
  await s.sync()
  const record=h.cache.load()!
  delete record.attempt!.payload.sleep_rules_version
  h.cache.save(record);s.dispose()
  const legacy=JSON.parse(JSON.stringify(record.attempt))
  const restored=h.make();restored.hydrate();await restored.sync()
  expect(h.write.mock.calls.at(-1)).toEqual([legacy.payload,legacy.key,legacy.eventAt])
  expect(h.view.pending).toBe(0)
})

it('retries an uncertain open-gifts command with its original payload and key without duplicating rewards',async()=>{
 const h=harness(),s=h.make();await s.sync()
 const command={type:'open-gifts'} as const
 expect(s.dispatch(command)).toBe(true)
 const optimistic=h.view.state!
 const write=h.write.getMockImplementation()!
 h.write.mockImplementationOnce(async(...args)=>{await write(...args);throw new Offline()});await s.sync()
 s.dispose()
 const restored=h.make();restored.hydrate()
 await restored.sync()
 expect(h.write.mock.calls[1]).toEqual(h.write.mock.calls[0])
 expect(h.view.state?.inventory).toEqual({ticket:1})
 expect(h.view.state?.balances).toEqual(optimistic.balances)
 expect(restored.dispatch(command)).toBe(false)
})

it('reports translated action errors separately from persistent network notices',async()=>{
 const h=harness(),s=h.make();await s.sync()
 h.load.mockRejectedValueOnce(new Error('unavailable'));await s.sync()
 const notice=h.view.notice
 expect(notice).toContain('Не удалось синхронизировать')
 expect(s.dispatch({type:'summon-1'})).toBe(false)
 expect(h.view.actionError?.message).toBe('Не хватает ресурсов')
 expect(h.view.notice).toBe(notice)
 const sequence=h.view.actionError!.sequence
 expect(s.dispatch({type:'summon-1'})).toBe(false)
 expect(h.view.actionError?.sequence).toBe(sequence+1)
 expect(h.write).not.toHaveBeenCalled()
 s.dispose()
})
it('queues safe commands only with feed, omits an empty settle, and preserves the same uncertain write on retry',async()=>{
 const h=harness(),funded=createInitialState(42,0);funded.balances.crystals=3000
 h.setCurrent(snapshot(1,funded))
 const s=h.make();s.hydrate();expect(s.dispatch({type:'safe-settle'})).toBe(false)
 await s.sync();expect(s.dispatch({type:'safe-settle'})).toBe(true);await s.sync()
 const count=h.write.mock.calls.length
 expect(s.dispatch({type:'safe-settle'})).toBe(false);await s.sync();expect(h.write).toHaveBeenCalledTimes(count)
 expect(s.dispatch({type:'safe-deposit',amount:500})).toBe(true)
 h.write.mockRejectedValueOnce(new Offline());await s.sync()
 const attempt=h.cache.load()!.attempt!
 await s.sync()
 expect(h.write.mock.calls.at(-1)).toEqual([attempt.payload,attempt.key,attempt.eventAt])
 expect(h.view.state?.safe.principal).toBe(500)
})

it('sends the exact uncertain v22 safe payload before replaying an upgrade in v24',async()=>{
 const h=harness()
 const {level,missed,...oldSafe}=initial.safe;void level;void missed
 const old={...initial,schemaVersion:22 as const,safe:{...oldSafe,principal:2000,rate:8,ready:130,accrued:16000,weekStart:yesterday,lastDay:today,lastNight:yesterday},balances:{...initial.balances,credits:500}}
 const deposit={type:'safe-deposit' as const,amount:100,expectedPrincipal:1900}
 const attempt={key:'00000000-0000-4000-8000-000000000022',eventAt:'1970-01-02T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:22,state:old,claims:[],sessions:[]}}
 h.cache.save(decodeCache({snapshot:{version:1,schemaVersion:22,state:old,claims:[]},initial:old,pendingCommands:[{command:deposit,nowMs:now},{command:{type:'safe-upgrade',levels:1,expectedLevel:0,feed},nowMs:now}],attempt}))
 const s=h.make();s.hydrate()
 await s.sync()
 expect(h.write.mock.calls[0]).toEqual([attempt.payload,attempt.key,attempt.eventAt])
 await s.sync()
 const next=h.write.mock.calls[1]![0]
 expect(next.schema_version).toBe(CURRENT_SCHEMA)
 expect(next.state).toMatchObject({safe:{...old.safe,level:1},balances:{credits:0}})
 expect(h.view.pending).toBe(0)
})

it('removes a weekly bonus after corrected sleep, preserves adjacent actions and never retries the rejected batch in a loop',async()=>{
 const h=harness(),base=createInitialState(42,0)
 base.balances.crystals=200
 for(const prefix of ['sleep','bedtime','chest-ideal-sleep'])base.localClaims[prefix+':'+today]=1
 h.setCurrent(snapshot(1,base))
 const ideal={...blank(today),sleep_logged:true,bed_before_target:true,wake_before_target:true,sleep_week:3}
 h.feedLoad.mockResolvedValue({...feed,today:ideal})
 const s=h.make();await s.sync()
 expect(s.dispatch({type:'CLAIM_SHTAB_DAY',day:today,feedDay:ideal,serverToday:today,claimed:[]})).toBe(true)
 expect(s.dispatch({type:'COLLECT_AFK'})).toBe(true)
 expect(s.dispatch({type:'wishlist-set',ids:['lyra']})).toBe(true)
 expect(h.view.state?.balances.crystals).toBe(1200)
 h.write.mockImplementationOnce(async()=>{
  h.feedLoad.mockResolvedValue({...feed,today:{...ideal,sleep_week:2,wake_before_target:false}})
  throw rpcError({code:'23514',message:'Sleep week threshold not earned'})
 })
 await s.sync()
 expect(h.write).toHaveBeenCalledTimes(2)
 expect(h.write.mock.calls[0]![0].claims).toEqual([{key:'sleep-week-3:'+today,day:today}])
 expect(h.write.mock.calls[1]![0].claims).toEqual([])
 expect(h.view.state?.balances.crystals).toBe(200)
 expect(h.view.state?.balances.credits).toBe(480)
 expect(h.view.state?.wishlist).toEqual(['lyra'])
 expect(h.view.state?.localClaims['sleep-week-3:'+today]).toBeUndefined()
 expect(h.cache.load()?.pendingCommands).toEqual([]);expect(h.cache.load()?.attempt).toBeNull()
 await s.sync();await s.sync()
 expect(h.write).toHaveBeenCalledTimes(2);expect(h.view.pending).toBe(0)
})
it('drops a rejected repetitions claim after correction while preserving adjacent actions',async()=>{
 const h=harness(),s=h.make()
 const before={...feed,today:{...blank(today),pushups:20}}
 h.feedLoad.mockResolvedValue(before);await s.sync()
 s.dispatch({type:'CLAIM_SHTAB_DAY',day:today,serverToday:today,feedDay:before.today,claimed:[]})
 s.dispatch({type:'COLLECT_AFK'})
 h.write.mockImplementationOnce(async()=>{
  h.feedLoad.mockResolvedValue({...feed,today:{...blank(today),pushups:0}})
  throw rpcError({code:'23514',message:'Invalid repetitions claim ratio'})
 })
 await s.sync()
 expect(h.view.pending).toBe(0)
 expect(h.view.state?.balances.crystals).toBe(0)
 expect(h.view.state?.rewardLog.some(row=>row.source==='pushups')).toBe(false)
 expect(h.view.state?.rewardLog.filter(row=>row.source==='afk')).toHaveLength(1)
 expect(h.view.state?.balances.credits).toBe(480)
 expect(h.write).toHaveBeenCalledTimes(2)
 expect(h.write.mock.calls[1]?.[0].claims).toEqual([])
 await s.sync();expect(h.write).toHaveBeenCalledTimes(2)
})
it('preserves v25 uncertain sends and rebuilds reward history only for current actions',async()=>{
 const h=harness(),{rewardLog,...base}=initial;void rewardLog
 const old={...base,schemaVersion:25 as const}
 const attempt={key:'00000000-0000-4000-8000-000000000026',eventAt:'1970-01-02T00:00:00Z',count:1,payload:{expected_version:1,schema_version:25,state:old,claims:[],sessions:[]}}
 h.cache.save(decodeCache({initial:old,snapshot:{version:1,schemaVersion:25,state:old,claims:[]},pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:now}],attempt}))
 const s=h.make();s.hydrate();await s.sync()
 expect(h.write.mock.calls[0]).toEqual([attempt.payload,attempt.key,attempt.eventAt])
 expect(h.view.state?.rewardLog).toEqual([])
 s.dispatch({type:'daily-login'});await s.sync()
 expect(h.view.state?.rewardLog).toMatchObject([{source:'daily-login',count:1}])
 await s.sync();expect(h.view.state?.rewardLog).toHaveLength(1)
})
it('notifies after each successful server synchronization and skips failures',async()=>{
 const h=harness(),onSynced=vi.fn()
 const controller=new GameSync({clock:{nowMs:()=>now},seed:()=>42,key:()=>crypto.randomUUID(),eventAt:()=>new Date(now).toISOString(),feed:{load:h.feedLoad},save:{load:h.load,write:h.write},cache:h.cache,onSynced},()=>{})
 await controller.sync();expect(onSynced).toHaveBeenCalledTimes(1)
 await controller.sync();expect(onSynced).toHaveBeenCalledTimes(2)
 h.load.mockRejectedValueOnce(new Offline())
 await controller.sync();expect(onSynced).toHaveBeenCalledTimes(2)
 controller.dispose()
})

it('queues ordered clicks during an unresolved send and drains them once in the next request',async()=>{
 const h=harness(),s=h.make();h.setCurrent(snapshot(1,{...initial,balances:{...initial.balances,credits:10000,crystals:1000}}));await s.sync()
 expect(s.dispatch({type:'COLLECT_AFK'})).toBe(true)
 let release!:()=>void,started!:()=>void
 const sending=new Promise<void>(resolve=>{started=resolve})
 const held=new Promise<void>(resolve=>{release=resolve})
 const write=h.write.getMockImplementation()!
 h.write.mockImplementationOnce(async(...args)=>{started();await held;return write(...args)})
 const syncing=s.sync();await sending
 const frozen=structuredClone(h.cache.load()!.attempt)
 expect(h.view.busy).toBe(true)
 expect(s.dispatch({type:'UPGRADE_COMPARTMENT',id:'bridge'})).toBe(true)
 expect(s.dispatch({type:'UPGRADE_COMPARTMENT',id:'bridge'})).toBe(true)
 expect(h.view.state?.compartments.bridge).toBe(3)
 expect(s.dispatch({type:'safe-deposit',amount:100})).toBe(true)
 expect(s.dispatch({type:'safe-withdraw'})).toBe(true)
 expect(h.cache.load()!.pendingCommands.slice(-2).map(p=>p.command)).toMatchObject([{type:'safe-deposit',expectedPrincipal:0},{type:'safe-withdraw',expectedPrincipal:100}])
 expect(h.cache.load()!.attempt).toEqual(frozen)
 expect(h.cache.load()!.pendingCommands.map(p=>p.command.type)).toEqual(['COLLECT_AFK','UPGRADE_COMPARTMENT','UPGRADE_COMPARTMENT','safe-deposit','safe-withdraw'])
 expect(s.sync()).toBe(syncing)
 release();await syncing
 expect(h.write).toHaveBeenCalledTimes(2)
 expect(h.write.mock.calls.map(([p])=>p.expected_version)).toEqual([1,2])
 expect(h.write.mock.calls.map(([p])=>p.state.compartments.bridge)).toEqual([1,3])
 expect(h.write.mock.calls[1]![0].state).toMatchObject({safe:{principal:0}})
 expect(h.write.mock.calls[1]![1]).not.toBe(h.write.mock.calls[0]![1])
 expect(h.view.pending).toBe(0)
 await s.sync();expect(h.write).toHaveBeenCalledTimes(2)
})
it('keeps a click queued during send failure without an automatic retry loop',async()=>{
 const h=harness(),s=h.make();await s.sync();s.dispatch({type:'COLLECT_AFK'})
 h.write.mockImplementationOnce(async()=>{expect(s.dispatch({type:'UPGRADE_COMPARTMENT',id:'bridge'})).toBe(true);throw new Offline()})
 await s.sync()
 expect(h.write).toHaveBeenCalledTimes(1);expect(h.view.pending).toBe(2)
 await s.sync();expect(h.view.pending).toBe(0);expect(h.view.state?.compartments.bridge).toBe(2)
})
it('hydrates the valid actions around an obsolete action and shows the partial recovery notice',()=>{
 const h=harness(),s=h.make()
 const record=decodeCache({snapshot:snapshot(),initial,pendingCommands:[
  {command:{type:'COLLECT_AFK'},nowMs:now},
  {command:{type:'removed-command'},nowMs:now},
  {command:{type:'UPGRADE_COMPARTMENT',id:'bridge'},nowMs:now},
 ],attempt:null})
 h.cache.save(record);s.hydrate()
 expect(h.view.pending).toBe(2);expect(h.view.state?.compartments.bridge).toBe(2)
 expect(h.view.notice).toBe('Часть несинхронизированных действий устарела после обновления и не применена')
})

it.each(['safe-settle','CLAIM_SHTAB_DAY','RECORD_PRACTICE','TRAINING_ROUND'] as const)('uses the explicit noOp flag for %s in dispatch and replay',async kind=>{
 let state=createInitialState(42,0)
 const round={difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:true}
 let command:Command,active:Command
 if(kind==='safe-settle'){
  active={type:kind,feed}
  const settled=applyCommand(state,active,now)
  if(!settled.ok)throw Error(settled.error)
  expect(settled.value.noOp).toBe(false)
  state=settled.value.state;command=active
 }else if(kind==='CLAIM_SHTAB_DAY'){
  command={...claim,feedDay:blank(today)} as Command
  active=claim
 }else if(kind==='RECORD_PRACTICE'){
  command={type:kind,day:today,game:'stroop',round}
  active={...command,round:{...round,interrupted:false}}
 }else{
  state.training={id:'no-op',day:today,zone:'morning',attempt:1,games:['stroop','memory','nback','stroop'],rounds:[],reward:null}
  command={type:kind,id:'no-op',index:0,game:'stroop',round,serverToday:today}
  active={...command,round:{...round,interrupted:false}}
 }
 const before=structuredClone(state),result=applyCommand(state,command,now)
 expect(result.ok&&result.value.noOp).toBe(true)
 expect(state).toEqual(before)
 const cached={snapshot:snapshot(1,state),initial:state,pendingCommands:[{command,nowMs:now}],attempt:null}
 const played=replay(cached,null)
 expect(played.kept).toEqual([]);expect(played.dropped).toBe(0)
 expect(played.claims).toEqual([]);expect(played.sessions).toEqual([]);expect(played.state).toEqual(state)
 if(kind!=='safe-settle')expect(applyCommand(state,active,now)).toMatchObject({ok:true,value:{noOp:false}})
 const h=harness(),s=h.make();h.setCurrent(snapshot(1,state));await s.sync()
 expect(s.dispatch(command)).toBe(false);expect(h.view.pending).toBe(0)
 await s.sync();expect(h.write).not.toHaveBeenCalled()
})
it('acknowledges a frozen attempt whose local commands are all obsolete without consuming its valid suffix',async()=>{
 const h=harness(),s=h.make()
 const paid={...initial,balances:{...initial.balances,credits:1000}}
 const attempt={key:'00000000-0000-4000-8000-000000000098',eventAt:'1970-01-02T00:00:00.000Z',count:1,
  payload:{expected_version:1,schema_version:CURRENT_SCHEMA,state:paid,claims:[],sessions:[]}}
 const record=decodeCache({snapshot:snapshot(),initial,attempt,pendingCommands:[
  {command:{type:'obsolete'},nowMs:now},{command:{type:'UPGRADE_COMPARTMENT',id:'bridge'},nowMs:now},
 ]})
 h.cache.save(record);s.hydrate();await s.sync()
 expect(h.write).toHaveBeenCalledTimes(2)
 expect(h.write.mock.calls[0]).toEqual([attempt.payload,attempt.key,attempt.eventAt])
 expect(h.write.mock.calls[1]![0].state.compartments.bridge).toBe(2)
 expect(h.view.pending).toBe(0)
})
