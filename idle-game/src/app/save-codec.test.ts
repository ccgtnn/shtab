import { expect,it } from 'vitest'
import { migrations, CURRENT_SCHEMA, createInitialState,type SaveStateV1,type SaveStateV2,type SaveStateV3,type SaveStateV4,type SaveStateV5,type SaveStateV6,type SaveStateV7,type SaveStateV9, replayCampaignBattle, applyCommand,bonusBoardAvailable } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { FutureSchema } from '../infra'
import { towerTestState,towerTestNow,towerTestMoves } from '../../tools/tower-test-fixture'
const current=createInitialState(42,0)
function withoutBonus(state:ReturnType<typeof createInitialState>){
 const {safe,factionChest,bonusBoards,towerConsolationsToday,...legacy}=state
 void safe;void factionChest;void bonusBoards;void towerConsolationsToday
 return legacy
}
function withoutTower(state:ReturnType<typeof createInitialState>) {
 const {adventClaimed,afkStoredHours,inventory,inventorySerial,inventoryGifts,towerFloor,towerWinsToday,towerDay,...old}=withoutBonus(state)
 void adventClaimed;void afkStoredHours;void inventory;void inventorySerial;void inventoryGifts;void towerFloor;void towerWinsToday;void towerDay
 return old
}
const {resonanceLevel,chest:currentChest,...preResonance}=withoutTower(current)
const withoutResonance={...preResonance,chest:{points:currentChest.points,log:currentChest.log}}
void resonanceLevel
const {neurosync,chest,equipment,lastDailyLogin,...preNeuro}=withoutResonance
void equipment;void lastDailyLogin
void chest
void neurosync
const v7:SaveStateV7={...preNeuro,schemaVersion:7,lastBattle:null}
const {campaign,campaignRng,freeSummons,lastBattle,...preCampaign}=v7
void campaign;void campaignRng;void freeSummons;void lastBattle
const v6:SaveStateV6={...preCampaign,schemaVersion:6}
const {summonPity,wishlist,starterSummonUsed,summonRng,lastSummon,...preSummon}=v6
void summonPity;void wishlist;void starterSummonUsed;void summonRng;void lastSummon
const v5:SaveStateV5={...preSummon,schemaVersion:5}
const {heroes,squad,shards,lastHeroResetDay,...previous}=v5
void heroes;void squad;void shards;void lastHeroResetDay
const v4:SaveStateV4={...previous,schemaVersion:4}
const {brain,training,zoneCounts,...old}=v4
void training;void zoneCounts
const v1:SaveStateV1={...old,schemaVersion:1}
it('decodes live v1 server shape and rejects future schemas',()=>{
  expect(decodeState(v1,1)).toEqual(current)
  expect(()=>decodeState({...current,schemaVersion:CURRENT_SCHEMA+1},CURRENT_SCHEMA+1)).toThrow(FutureSchema)
})
it('migrates cached state but preserves exact uncertain v1 request',()=>{
  const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:1,state:v1,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:1,state:v1,claims:[]},initial:v1,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.initial).toEqual(current)
  expect(decoded.snapshot.state).toEqual(current)
  expect(decoded.snapshot.schemaVersion).toBe(CURRENT_SCHEMA)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})

it('migrates v2 difficulty above 35 and preserves v2 in-flight payload',()=>{
  const v2:SaveStateV2={...old,schemaVersion:2,brain:{stroop:{difficulty:97,lastBand:'good'}}}
  const attempt={key:'00000000-0000-4000-8000-000000000002',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:2,state:v2,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:2,state:v2,claims:[]},initial:v2,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.snapshot.state?.brain.stroop).toEqual({rank:1,difficulty:97,lastBand:'good',highStreak:0})
  expect(decoded.snapshot.state?.brain.memory).toEqual(current.brain.memory)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})

it('migrates v3 and keeps its in-flight request identical',()=>{
  const v3:SaveStateV3={...old,schemaVersion:3,brain}
  const attempt={key:'00000000-0000-4000-8000-000000000003',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:3,state:v3,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:3,state:v3,claims:[]},initial:v3,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.snapshot.state).toEqual(current)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})

it('accepts legacy pending feed without inventing tracker weights and preserves uncertain payload',()=>{
  const day='1970-01-01'
  const feedDay={day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:1,habits_total:3,main_task_done:false}
  const cmd={type:'CLAIM_SHTAB_DAY',day,feedDay,claimed:[],serverToday:day}
  const attempt={key:'00000000-0000-4000-8000-000000000004',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:4,state:v4,claims:[{key:'habits:'+day,day,ratio:.3333}],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:4,state:v4,claims:[]},initial:current,pendingCommands:[{command:cmd,nowMs:0}],attempt}
  expect(decodeCache(raw).pendingCommands[0]?.command).toEqual(cmd)
  expect(decodeCache(raw).attempt).toEqual(attempt)
})

it('preserves absent and present session rank in an uncertain write payload',()=>{
  const legacy={id:'00000000-0000-4000-8000-000000000011',day:'1970-01-01',game:'stroop',difficulty:10,q:.5,duration_ms:1000}
  const ranked={...legacy,id:'00000000-0000-4000-8000-000000000012',rank:3}
  const attempt={key:'00000000-0000-4000-8000-000000000013',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:4,state:v4,claims:[],sessions:[legacy,ranked]}}
  const raw={snapshot:{version:1,schemaVersion:4,state:v4,claims:[]},initial:current,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  expect(decodeCache(raw).attempt).toEqual(attempt)
  expect(Object.hasOwn(decodeCache(raw).attempt!.payload.sessions[0]!,'rank')).toBe(false)
})

it('migrates v4 without losses and preserves its in-flight payload',()=>{
  const legacy={...v4,balances:{...v4.balances,heroXp:123}}
  expect(decodeState(legacy,4)).toEqual({...current,balances:legacy.balances})
  const attempt={key:'00000000-0000-4000-8000-000000000015',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:4,state:legacy,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:4,state:legacy,claims:[]},initial:legacy,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  expect(decodeCache(raw).attempt).toEqual(attempt)
  expect(decodeCache(raw).snapshot.state?.heroes).toEqual({})
  expect(decodeCache(raw).snapshot.state?.squad).toEqual([null,null,null,null,null])
})

it('migrates v5 crew without losses and preserves exact old attempt',()=>{
  const legacy={...v5,shards:23,balances:{...v5.balances,crystals:999}}
  const decoded=decodeState(legacy,5)
  expect(decoded).toEqual({...current,shards:23,balances:legacy.balances})
  expect(decoded.starterSummonUsed).toBe(false)
  const attempt={key:'00000000-0000-4000-8000-000000000016',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:5,state:legacy,claims:[],sessions:[]}}
  expect(decodeCache({snapshot:{version:1,schemaVersion:5,state:legacy,claims:[]},initial:legacy,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
})
it('keeps v6 summon data and pending wishlist command on round-trip',()=>{
  const state={...current,summonPity:29,wishlist:['lyra','nox'],starterSummonUsed:true,summonRng:123,lastSummon:[{id:'mia',kind:'new' as const}]}
  const raw={snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state,claims:[]},initial:current,pendingCommands:[{command:{type:'wishlist-set',ids:['lyra']},nowMs:0}],attempt:null}
  expect(decodeCache(JSON.parse(JSON.stringify(raw)))).toEqual(raw)
  expect(()=>decodeState({...state,summonPity:50},CURRENT_SCHEMA)).toThrow()
  expect(()=>decodeState({...state,wishlist:['mia']},CURRENT_SCHEMA)).toThrow()
})

it('migrates v6 including summon collection and preserves exact old attempt',()=>{
  const legacy={...v6}
  const state={...legacy,shards:23,wishlist:['lyra'],summonPity:20,starterSummonUsed:true}
  expect(decodeState(state,6)).toEqual({...current,shards:23,wishlist:['lyra'],summonPity:20,starterSummonUsed:true})
  const attempt={key:'00000000-0000-4000-8000-000000000017',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:6,state,claims:[],sessions:[]}}
  expect(decodeCache({snapshot:{version:1,schemaVersion:6,state,claims:[]},initial:state,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
})

it('migrates v7 receipt with multiplier 1 and preserves legacy in-flight bytes',()=>{
  const s=createInitialState(42,0)
  s.heroes.seira={level:20,stars:1,breakthroughs:[10],invested:{credits:0,heroXp:0,essence:0}}
  s.squad=['seira',null,null,null,null]
  const r=applyCommand(s,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng},0)
  if(!r.ok)throw Error(r.error)
  const fresh=r.value.state
  const {neuroSync,attackMultiplier,startingEnergy,skillRules,...battle}=fresh.lastBattle!;void neuroSync;void attackMultiplier;void startingEnergy;void skillRules
  const {resonanceLevel,neurosync,chest,equipment,lastDailyLogin,...old}=withoutTower(fresh);void resonanceLevel;void neurosync;void chest;void equipment;void lastDailyLogin
  const legacy={...old,schemaVersion:7,lastBattle:battle}
  expect(decodeState(legacy,7)).toEqual({...fresh,rewardLog:[],equipment:current.equipment,lastBattle:{...fresh.lastBattle!,skillRules:'legacy'}})
  expect(replayCampaignBattle(decodeState(legacy,7).lastBattle!)).toEqual(replayCampaignBattle(fresh.lastBattle!))
  const attempt={key:'00000000-0000-4000-8000-000000000018',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:7,state:legacy,claims:[],sessions:[]}}
  expect(decodeCache({snapshot:{version:1,schemaVersion:7,state:legacy,claims:[]},initial:legacy,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
  const buffed={...fresh,neurosync:{day:'1970-01-01',bestQ:.8},lastBattle:{...fresh.lastBattle!,neuroSync:1.12}}
  expect(decodeState(JSON.parse(JSON.stringify(buffed)),CURRENT_SCHEMA)).toEqual(buffed)
  expect(()=>decodeState({...buffed,neurosync:{day:'1970-01-01',bestQ:1.1}},CURRENT_SCHEMA)).toThrow()
})

it('migrates v8 battle without applying current ship levels retroactively, preserves in-flight payload',()=>{
  const s=createInitialState(42,0)
  s.heroes.seira={level:20,stars:1,breakthroughs:[10],invested:{credits:0,heroXp:0,essence:0}}
  s.squad=['seira',null,null,null,null]
  const result=applyCommand(s,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng},0)
  if(!result.ok)throw Error(result.error)
  const fresh=result.value.state
  const {attackMultiplier,startingEnergy,skillRules,...battle}=fresh.lastBattle!;void attackMultiplier;void startingEnergy;void skillRules
  const {resonanceLevel,chest,equipment,lastDailyLogin,...beforeChest}=withoutTower(fresh);void chest;void equipment;void lastDailyLogin
  void resonanceLevel
  const legacy={...beforeChest,schemaVersion:8,compartments:{...fresh.compartments,armory:35,reactor:35,synchronizer:35},lastBattle:battle}
  const decoded=decodeState(legacy,8)
  expect(decoded.lastBattle).toEqual({...fresh.lastBattle!,skillRules:'legacy'})
  expect(replayCampaignBattle(decoded.lastBattle!)).toEqual(replayCampaignBattle(fresh.lastBattle!))
  const attempt={key:'00000000-0000-4000-8000-000000000019',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:8,state:legacy,claims:[],sessions:[]}}
  expect(decodeCache({snapshot:{version:1,schemaVersion:8,state:legacy,claims:[]},initial:legacy,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
  const boosted={...decoded,lastBattle:{...decoded.lastBattle!,neuroSync:1.25,attackMultiplier:1.15,startingEnergy:30}}
  expect(decodeState(JSON.parse(JSON.stringify(boosted)),CURRENT_SCHEMA)).toEqual(boosted)
  expect(()=>decodeState({...boosted,lastBattle:{...boosted.lastBattle,startingEnergy:31}},CURRENT_SCHEMA)).toThrow()
})

it('migrates v9 battle to legacy skill thresholds and preserves exact in-flight request',()=>{
  const s=createInitialState(42,0)
  s.heroes.mia={level:20,stars:3,breakthroughs:[10],invested:{credits:0,heroXp:0,essence:0}}
  s.squad=[null,null,'mia',null,null]
  const result=applyCommand(s,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng},0)
  if(!result.ok)throw Error(result.error)
  const fresh=result.value.state
  const {skillRules,...battle}=fresh.lastBattle!;void skillRules
  const historical={...battle,skillRules:'legacy' as const}
  const log=replayCampaignBattle(historical)
  const {resonanceLevel,chest,equipment,lastDailyLogin,...beforeChest}=withoutTower(fresh);void chest;void equipment;void lastDailyLogin
  void resonanceLevel
  const old:SaveStateV9={...beforeChest,schemaVersion:9,lastBattle:{...battle,winner:log.winner,durationMs:log.durationMs}}
  const migrated=decodeState(old,9)
  expect(migrated.heroes).toEqual(old.heroes)
  expect(migrated.lastBattle?.skillRules).toBe('legacy')
  expect(replayCampaignBattle(migrated.lastBattle!)).toEqual(log)
  const attempt={key:'00000000-0000-4000-8000-000000000020',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:9,state:old,claims:[],sessions:[]}}
  expect(decodeCache({snapshot:{version:1,schemaVersion:9,state:old,claims:[]},initial:old,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
})

it('migrates v10 to empty chest without changing an existing save or in-flight wire payload',()=>{
  const {chest,equipment,lastDailyLogin,...legacy}=withoutResonance
  void equipment;void lastDailyLogin
  const old={...legacy,schemaVersion:10 as const}
  const attempt={key:'00000000-0000-4000-8000-000000000021',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:10,state:old,claims:[],sessions:[]}}
  expect(decodeState(old,10)).toEqual({...current,chest:{...chest,history:[]}})
  expect(decodeCache({snapshot:{version:1,schemaVersion:10,state:old,claims:[]},initial:old,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
  const state={...current,chest:{points:65,log:{'1970-01-01':['barbell','ideal_sleep']},history:[]}}
  expect(decodeState(state,CURRENT_SCHEMA)).toEqual(state)
  expect(()=>decodeState({...state,chest:{points:1,log:{'1970-01-01':['barbell','barbell']}}},CURRENT_SCHEMA)).toThrow()
})

it('migrates v11 and preserves exact in-flight v11 payload; validates equipped references',()=>{
 const {equipment,lastDailyLogin,...rest}=withoutResonance;void equipment;void lastDailyLogin
 const legacy={...rest,schemaVersion:11 as const}
 const attempt={key:'00000000-0000-4000-8000-000000000022',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:11,state:legacy,claims:[],sessions:[]}}
 expect(decodeState(legacy,11)).toEqual(current)
 expect(decodeCache({snapshot:{version:1,schemaVersion:11,state:legacy,claims:[]},initial:legacy,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}).attempt).toEqual(attempt)
 expect(()=>decodeState({...current,equipment:{...current.equipment,equipped:{mia:{weapon:'eq-1'}}}},CURRENT_SCHEMA)).toThrow()
})

it('preserves personal auto-equip in the offline command queue with the current save schema',()=>{
 const cmd={type:'equip-best-hero',heroId:'seira'} as const
 const raw={snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state:current,claims:[]},initial:current,pendingCommands:[{command:cmd,nowMs:0}],attempt:null}
 expect(decodeCache(JSON.parse(JSON.stringify(raw))).pendingCommands[0]?.command).toEqual(cmd)
})

it('migrates v12 gear in cache while retrying the original v12 payload',()=>{
 const gear={id:'eq-1',slot:'armor',rarity:'common',level:6}
 const old={...withoutResonance,schemaVersion:12,equipment:{...current.equipment,serial:1,items:[gear]}}
 const cmd={type:'refine-equipment',itemId:'eq-2',sacrificeId:'eq-3',targetTier:2}
 const attempt={key:'00000000-0000-4000-8000-000000000013',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:12,state:old,claims:[],sessions:[]}}
 const cache=decodeCache({snapshot:{version:1,schemaVersion:12,state:old,claims:[]},initial:old,pendingCommands:[{command:cmd,nowMs:0}],attempt})
 expect(cache.attempt).toEqual(attempt)
 expect(cache.snapshot.state?.equipment.items).toEqual([{...gear,level:5,tier:0,investedXp:998}])
 expect(cache.snapshot.state?.equipment.equipXp).toBe(449)
 expect(cache.pendingCommands[0]?.command).toEqual(cmd)
})

it('round-trips bound gear and rejects inconsistent gear assignments',()=>{
 const state={...current,heroes:{mia:{level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}},runa:{level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}}}
 const item={id:'eq-1',slot:'booster',rarity:'mythic',faction:'aurora',level:30,tier:4,investedXp:300000,boundHeroId:'mia'}
 const equipment={...state.equipment,serial:1,items:[item],equipped:{mia:{booster:'eq-1'}}}
 expect(decodeState({...state,equipment},state.schemaVersion).equipment).toEqual(equipment)
 expect(()=>decodeState({...state,equipment:{...equipment,equipped:{runa:{booster:'eq-1'}}}},state.schemaVersion)).toThrow()
})

it('migrates an unlocked v13 save and keeps the original v13 write payload',()=>{
 const old={...withoutResonance,schemaVersion:13,maxReachedChapter:25}
 const cmd={type:'COLLECT_AFK'}
 const attempt={key:'00000000-0000-4000-8000-000000000023',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:13,state:old,claims:[],sessions:[]}}
 const cache=decodeCache({snapshot:{version:1,schemaVersion:13,state:old,claims:[]},initial:old,pendingCommands:[{command:cmd,nowMs:0}],attempt})
 expect(cache.attempt).toEqual(attempt)
 expect(cache.snapshot.state?.resonanceLevel).toBe(1)
 expect(cache.snapshot.state?.schemaVersion).toBe(CURRENT_SCHEMA)
})

it('preserves v15 resonance, chest history and exact uncertain payload when adding tower v16',()=>{
 const {adventClaimed,afkStoredHours,inventory,inventorySerial,inventoryGifts,towerFloor,towerWinsToday,towerDay,...legacy}=withoutBonus(createInitialState(42,0))
 void adventClaimed;void afkStoredHours;void inventory;void inventorySerial;void inventoryGifts;void towerFloor;void towerWinsToday;void towerDay
 const state={...legacy,schemaVersion:15 as const,resonanceLevel:105,maxReachedChapter:40,
   chest:{...legacy.chest,history:[{kind:'open' as const,day:'2026-12-07',heroId:'lyra',points:60}]}}
 const attempt={key:'00000000-0000-4000-8000-000000000016',eventAt:'2026-12-07T12:00:00.000Z',count:1,
   payload:{expected_version:1,schema_version:15,state,claims:[],sessions:[]}}
 const result=decodeCache({snapshot:{version:1,schemaVersion:15,state,claims:[]},initial:state,
   pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt})
 expect(result.attempt).toEqual(attempt)
 expect(result.snapshot.state).toEqual({...state,schemaVersion:CURRENT_SCHEMA,safe:current.safe,factionChest:current.factionChest,towerFloor:0,towerWinsToday:0,towerDay:null,inventory:current.inventory,inventorySerial:current.inventorySerial,inventoryGifts:current.inventoryGifts,adventClaimed:{},afkStoredHours:0,towerConsolationsToday:0,bonusBoards:{}})
 expect(decodeState(result.snapshot.state,CURRENT_SCHEMA)).toEqual(result.snapshot.state)
})


it('advances every registered migration by exactly one version from v1 through the current version',()=>{
 let data:unknown=v1
 for(let version=1;version<CURRENT_SCHEMA;version++){
  data=migrations[version]!(data)
  expect((data as {schemaVersion:number}).schemaVersion).toBe(version+1)
 }
 expect(decodeState(data,CURRENT_SCHEMA)).toEqual(current)
})

it('adds an update gift to v16 exactly once and preserves its original uncertain request',()=>{
 const {adventClaimed,afkStoredHours,inventory,inventorySerial,inventoryGifts,...legacy}=withoutBonus(createInitialState(42,0))
 void adventClaimed;void afkStoredHours;void inventory;void inventorySerial;void inventoryGifts
 const state={...legacy,schemaVersion:16 as const}
 const attempt={key:'00000000-0000-4000-8000-000000000017',eventAt:'2026-12-07T12:00:00.000Z',count:1,
  payload:{expected_version:1,schema_version:16,state,claims:[],sessions:[]}}
 const cache=decodeCache({snapshot:{version:1,schemaVersion:16,state,claims:[]},initial:state,
  pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt})
 expect(cache.attempt).toEqual(attempt)
 expect(cache.snapshot.state?.inventory).toEqual({gift:1})
 const opened=applyCommand(cache.snapshot.state!,{type:'open-item',itemId:'gift'},0)
 if(!opened.ok)throw Error(opened.error)
 expect(decodeState(opened.value.state,CURRENT_SCHEMA).inventory).toEqual({ticket:1})
 expect(decodeState(opened.value.state,CURRENT_SCHEMA).balances.crystals).toBe(300)
 const pending={...cache,attempt:null,pendingCommands:[{command:{type:'open-item',itemId:'ticket',count:1},nowMs:0}]}
 expect(decodeCache(pending).pendingCommands).toEqual(pending.pendingCommands)
})

it('round trips a seasonal battle with the mind-week maximum Neurosync cap',()=>{
 const day='2027-02-08'
 const state=createInitialState(42,0)
 for(const id of ['seira','gretta','lyra','mia','selena'])state.heroes[id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad=['seira','gretta','lyra','mia','selena']
 state.compartments.synchronizer=35
 state.neurosync={day,bestQ:1}
 const result=applyCommand(state,{type:'battle-resolve',chapter:1,stage:1,seed:state.campaignRng},0,undefined,day)
 if(!result.ok)throw Error(result.error)
 expect(result.value.state.lastBattle?.neuroSync).toBeCloseTo(1.3)
 expect(decodeState(result.value.state,CURRENT_SCHEMA)).toEqual(result.value.state)
})

it('migrates v18 progress without changing its in-flight write',()=>{
  const state=towerTestState()
  const fought=applyCommand(state,{type:'tower-battle',floor:1},towerTestNow)
  if(!fought.ok)throw Error(fought.error)
  const legacy={...withoutBonus(fought.value.state),schemaVersion:18 as const,
    equipment:{...state.equipment,equipXp:437,serial:1,items:[
      {id:'eq-1',slot:'weapon' as const,rarity:'common' as const,level:1,tier:0,investedXp:10},
    ],equipped:{seira:{weapon:'eq-1'}}},
    inventory:{...state.inventory,ticket:3},adventClaimed:{'2026':[1,2]},afkStoredHours:1.5}
  const attempt={key:'00000000-0000-4000-8000-000000000018',eventAt:'2026-12-07T12:00:00.000Z',count:1,
    payload:{expected_version:1,schema_version:18,state:legacy,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:18,state:legacy,claims:[]},initial:legacy,
    pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:towerTestNow}],attempt}
  const restored=decodeCache(JSON.parse(JSON.stringify(raw)))
  expect(restored.snapshot.state).toEqual({...legacy,schemaVersion:CURRENT_SCHEMA,rewardLog:[],safe:current.safe,factionChest:current.factionChest,towerConsolationsToday:0,bonusBoards:{}})
  expect(restored.initial).toEqual({...legacy,schemaVersion:CURRENT_SCHEMA,rewardLog:[],safe:current.safe,factionChest:current.factionChest,towerConsolationsToday:0,bonusBoards:{}})
  expect(restored.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(restored))).attempt).toEqual(attempt)
})

it('round-trips v20 with board moves and effects; caps the command at 200 moves',()=>{
  const initial=towerTestState(35)
  const command={type:'tower-battle' as const,floor:1,moves:towerTestMoves()}
  const result=applyCommand(initial,command,towerTestNow)
  if(!result.ok)throw Error(result.error)
  const state=result.value.state
  const attempt={key:'00000000-0000-4000-8000-000000000019',eventAt:'2026-12-07T12:00:00.000Z',count:1,
    payload:{expected_version:1,schema_version:CURRENT_SCHEMA,state,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state:initial,claims:[]},initial,
    pendingCommands:[{command,nowMs:towerTestNow}],attempt}
  expect(decodeCache(JSON.parse(JSON.stringify(raw)))).toEqual(raw)
  const restored=decodeState(JSON.parse(JSON.stringify(state)),CURRENT_SCHEMA)
  expect(restored).toEqual(state)
  expect(restored.lastBattle?.boardEffects?.some(effect=>!Number.isInteger(effect.amount))).toBe(true)
  expect(replayCampaignBattle(restored.lastBattle!)).toEqual(replayCampaignBattle(state.lastBattle!))
  const oversized={...raw,pendingCommands:[{command:{...command,moves:towerTestMoves(1,201)},nowMs:towerTestNow}]}
  expect(decodeCache(oversized).pendingCommands).toEqual([])
})

it('migrates v19 and preserves legacy battle rewards, replay and the exact in-flight payload',()=>{
  const current=towerTestState()
  const battle=applyCommand(current,{type:'tower-battle',floor:1},towerTestNow)
  if(!battle.ok)throw Error(battle.error)
  const lastBattle={...battle.value.state.lastBattle!,energyInjections:[{tMs:100,amount:6}],
    boardReward:{credits:4,heroXp:2,essence:1,equipXp:3}}
  const {safe,factionChest,bonusBoards,towerConsolationsToday,...old}=battle.value.state
  void safe;void factionChest;void bonusBoards;void towerConsolationsToday
  const legacy={...old,schemaVersion:19,lastBattle,localClaims:{'training-morning:2026-12-07':1}}
  const attempt={key:'00000000-0000-4000-8000-000000000019',eventAt:'2026-12-07T12:00:00.000Z',count:1,
    payload:{expected_version:1,schema_version:19,state:legacy,claims:[],sessions:[]}}
  const cache=decodeCache({snapshot:{version:1,schemaVersion:19,state:legacy,claims:[]},initial:legacy,
    pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:towerTestNow}],attempt})
  expect(cache.attempt).toEqual(attempt)
  expect(cache.initial).toEqual({...legacy,schemaVersion:CURRENT_SCHEMA,rewardLog:[],safe:current.safe,factionChest:current.factionChest,towerConsolationsToday:0,bonusBoards:{}})
  expect(bonusBoardAvailable(cache.initial,'2026-12-07','morning')).toBe(true)
  expect(replayCampaignBattle(cache.initial.lastBattle!)).toEqual(replayCampaignBattle(lastBattle))
})

it('round-trips an open-gifts queued command and its exact v20 attempt',()=>{
 const command={type:'open-gifts' as const}
 const {safe,factionChest,...rest}=current;void safe;void factionChest
 const v20={...rest,schemaVersion:20 as const}
 const record={snapshot:{version:1,schemaVersion:20,state:v20,claims:[]},initial:v20,
  pendingCommands:[{command,nowMs:0}],attempt:{key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,
   payload:{expected_version:1,schema_version:20,state:v20,claims:[],sessions:[]}}}
 const decoded=decodeCache(JSON.parse(JSON.stringify(record)))
 expect(decoded.pendingCommands[0]?.command).toEqual(command)
 expect(decoded.attempt).toEqual(record.attempt)
 expect(decoded.initial.schemaVersion).toBe(CURRENT_SCHEMA)
})

it('round-trips current wishlists with five released SSR',()=>{
 const old=createInitialState(42,0);old.wishlist=['lyra','nox']
 expect(decodeState(JSON.parse(JSON.stringify(old)),CURRENT_SCHEMA).wishlist).toEqual(['lyra','nox'])
 const expanded={...old,wishlist:['talia','dina','bastia','mirazh','lu']}
 expect(decodeState(JSON.parse(JSON.stringify(expanded)),CURRENT_SCHEMA).wishlist).toEqual(expanded.wishlist)
 expect(decodeState(expanded,CURRENT_SCHEMA).schemaVersion).toBe(CURRENT_SCHEMA)
})
it('migrates a real v20 uncertain send unchanged while retaining a faction chest command',()=>{
 const {safe,factionChest,...rest}=current;void safe;void factionChest
 const old={...rest,schemaVersion:20 as const,summonPity:29,wishlist:['lyra','nox']}
 const command={type:'faction-chest-buy' as const,eventId:'2026-12-21',index:0}
 const attempt={key:'00000000-0000-4000-8000-000000000020',eventAt:'2026-12-21T12:00:00.000Z',count:1,payload:{expected_version:1,schema_version:20,state:old,claims:[],sessions:[]}}
 const record={snapshot:{version:1,schemaVersion:20,state:old,claims:[]},initial:old,pendingCommands:[{command,nowMs:0}],attempt}
 const decoded=decodeCache(JSON.parse(JSON.stringify(record)))
 expect(decoded.attempt).toEqual(attempt);expect(decoded.initial.summonPity).toBe(29)
 expect(decoded.initial.factionChest).toEqual(current.factionChest)
 expect(decoded.pendingCommands[0]!.command).toEqual(command)
 expect(decodeCache({...record,pendingCommands:[{command:{...command,index:5},nowMs:0}]}).pendingCommands).toEqual([])
})
it('migrates an exact v21 uncertain request while preserving its faction chest and queued safe command',()=>{
 const {safe,...rest}=current;void safe
 const old={...rest,schemaVersion:21 as const,summonPity:29,wishlist:['lyra'],factionChest:{eventId:'2026-12-21',bought:2,rng:123}}
 const attempt={key:'00000000-0000-4000-8000-000000000021',eventAt:'2026-12-21T12:00:00.000Z',count:1,payload:{expected_version:1,schema_version:21,state:old,claims:[],sessions:[]}}
 const command={type:'safe-deposit' as const,amount:500,expectedPrincipal:0,feed:{today:{day:'2026-12-21',sleep_logged:true,bed_before_target:true,wake_before_target:true},yesterday:{day:'2026-12-20',sleep_logged:false,bed_before_target:false}}}
 const record={snapshot:{version:1,schemaVersion:21,state:old,claims:[]},initial:old,pendingCommands:[{command,nowMs:0}],attempt}
 const out=decodeCache(JSON.parse(JSON.stringify(record)))
 expect(out.attempt).toEqual(attempt);expect(out.initial.safe).toEqual(current.safe)
 expect(out.initial.factionChest).toEqual(old.factionChest);expect(out.initial.summonPity).toBe(29)
 expect(out.pendingCommands[0]!.command).toEqual(command)
})

it('migrates v22 safe losslessly while preserving its uncertain payload and queued upgrade',()=>{
 const current=createInitialState(42,0)
 const legacySafe={principal:2700,rate:11,accrued:823400,ready:480,weekStart:'2026-12-04',lastDay:'2026-12-08',lastNight:'2026-12-07'}
 const old={...current,schemaVersion:22 as const,safe:legacySafe}
 const attempt={key:'00000000-0000-4000-8000-000000000022',eventAt:'2026-12-08T12:00:00.000Z',count:1,payload:{expected_version:1,schema_version:22,state:old,claims:[],sessions:[]}}
 const upgrade={type:'safe-upgrade',levels:10,expectedLevel:0}
 const raw={snapshot:{version:1,schemaVersion:22,state:old,claims:[]},initial:old,pendingCommands:[{command:{type:'safe-deposit',amount:100,expectedPrincipal:2600},nowMs:0},{command:upgrade,nowMs:0}],attempt}
 const before=JSON.stringify(raw),out=decodeCache(raw)
 expect(out.initial).toEqual({...old,schemaVersion:CURRENT_SCHEMA,cabins:current.cabins,safe:{...legacySafe,level:0,missed:false}})
 expect(out.snapshot.state).toEqual(out.initial);expect(out.snapshot.schemaVersion).toBe(CURRENT_SCHEMA)
 expect(out.attempt).toEqual(attempt);expect(Object.hasOwn(out.attempt!.payload.state,'safe')).toBe(true)
 expect(Object.hasOwn((out.attempt!.payload.state as typeof old).safe,'level')).toBe(false)
 expect(out.pendingCommands[1]!.command).toEqual(upgrade)
 expect(decodeCache(JSON.parse(JSON.stringify(out))).attempt).toEqual(attempt)
 expect(JSON.stringify(raw)).toBe(before)
 expect(()=>decodeState({...old,safe:{...legacySafe,principal:3001}},22)).toThrow()
 expect(decodeCache({...raw,pendingCommands:[{command:{...upgrade,levels:2},nowMs:0}]}).pendingCommands).toEqual([])
})
it.each([[0,3000],[1,3070],[50,6500],[100,10000]])('v24 caps deposits at the capacity of level %s',(level,capacity)=>{
 const state=createInitialState(42,0)
 state.safe={...state.safe,level,principal:capacity!,weekStart:'2026-12-08',lastDay:'2026-12-08'}
 expect(decodeState(state,CURRENT_SCHEMA)).toEqual(state)
 expect(()=>decodeState({...state,safe:{...state.safe,principal:capacity!+1}},CURRENT_SCHEMA)).toThrow()
 for(const invalidLevel of [-1,0.5,101])expect(()=>decodeState({...state,safe:{...state.safe,level:invalidLevel}},CURRENT_SCHEMA)).toThrow()
})
it('migrates v23 level and principal without changing a pending v23 request or legacy streak claim',()=>{
 const current=createInitialState(42,0),{missed,...safe}=current.safe;void missed
 const old={...current,schemaVersion:23 as const,safe:{...safe,level:50,principal:6000,rate:12,accrued:120000,ready:950,weekStart:'2026-12-04',lastDay:'2026-12-08',lastNight:'2026-12-07'}}
 const claim={key:'sleep-streak:2026-12-08',day:'2026-12-08'}
 const attempt={key:'00000000-0000-4000-8000-000000000023',eventAt:'2026-12-08T12:00:00.000Z',count:1,payload:{expected_version:1,schema_version:23,state:old,claims:[claim],sessions:[]}}
 const raw={snapshot:{version:1,schemaVersion:23,state:old,claims:[]},initial:old,pendingCommands:[{command:{type:'safe-settle'},nowMs:0}],attempt}
 const copy=JSON.stringify(raw),out=decodeCache(raw)
 expect(out.initial).toEqual({...old,schemaVersion:CURRENT_SCHEMA,cabins:current.cabins,safe:{...old.safe,missed:false}})
 expect(out.snapshot.state).toEqual(out.initial);expect(out.snapshot.schemaVersion).toBe(CURRENT_SCHEMA)
 expect(out.attempt).toEqual(attempt);expect(decodeCache(JSON.parse(JSON.stringify(out))).attempt).toEqual(attempt)
 expect(JSON.stringify(raw)).toBe(copy)
})
it('migrates v25 with an empty reward log and retains exact in-flight bytes',()=>{
 const {rewardLog,...base}=createInitialState(1,0);void rewardLog
 const old={...base,schemaVersion:25 as const}
 const attempt={key:'00000000-0000-4000-8000-000000000026',eventAt:'1970-01-01T00:00:00Z',count:1,payload:{expected_version:1,schema_version:25,state:old,claims:[],sessions:[]}}
 const bytes=JSON.stringify(attempt)
 const decoded=decodeCache({initial:old,snapshot:{version:1,schemaVersion:25,state:old,claims:[]},pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt})
 expect(decoded.initial).toEqual({...old,schemaVersion:CURRENT_SCHEMA,rewardLog:[]})
 expect(JSON.stringify(decoded.attempt)).toBe(bytes)
})
it('roundtrips Beyond heroes and reinforcement snapshots at the existing version, leaving old saves unchanged',()=>{
 const old=createInitialState(7,0)
 expect(decodeState(JSON.parse(JSON.stringify(old)),old.schemaVersion)).toEqual(old)
 const state=createInitialState(7,0)
 state.heroes.zovushchaya={level:10,stars:3,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const decoded=decodeState(JSON.parse(JSON.stringify(state)),state.schemaVersion)
 expect(decoded.schemaVersion).toBe(old.schemaVersion)
 expect(decoded.heroes.zovushchaya).toEqual(state.heroes.zovushchaya)
})
it('preserves reinforcement candidates in a new battle receipt without adding them to the collection',async()=>{
 const { playerTeam }=await import('../meta')
 const state=createInitialState(7,0)
 state.heroes.zovushchaya={level:10,stars:3,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad=[null,null,'zovushchaya',null,null]
 const teamA=playerTeam(state),teamB=[{...teamA[0]!,id:'B-0',heroId:'mia',reinforcements:undefined}]
 state.lastBattle={chapter:1,stage:1,seed:42,teamA,teamB,neuroSync:1,attackMultiplier:1,startingEnergy:0,skillRules:'rarity',winner:'timeout',durationMs:90000,firstClear:false,reward:{credits:0,heroXp:0,essence:0,crystals:0},freeSummons:0}
 const decoded=decodeState(JSON.parse(JSON.stringify(state)),state.schemaVersion)
 expect(decoded.lastBattle?.teamA[0]?.reinforcements).toEqual(teamA[0]?.reinforcements)
 expect(decoded.heroes).toEqual(state.heroes)
})

it.each(['cabins','events'] as const)('blocks future %s in the uncertain payload before cache recovery can overwrite it',module=>{
 const state={...current,[module]:{version:999,data:{future:true}}}
 const attempt={key:'00000000-0000-4000-8000-000000000099',eventAt:'2026-12-09T12:00:00.000Z',count:1,
  payload:{expected_version:1,schema_version:CURRENT_SCHEMA,state,claims:[],sessions:[]}}
 const raw={snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state:current,claims:[]},initial:current,
  pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
 const before=JSON.stringify(raw)
 expect(()=>decodeCache(raw)).toThrow(FutureSchema)
 expect(JSON.stringify(raw)).toBe(before)
})
it('filters pending actions individually and adjusts only the local uncertain prefix',()=>{
 const pending={command:{type:'COLLECT_AFK'},nowMs:0}
 const attempt={key:'00000000-0000-4000-8000-000000000098',eventAt:'2026-12-09T12:00:00.000Z',count:2,
  payload:{expected_version:1,schema_version:CURRENT_SCHEMA,state:current,claims:[],sessions:[]}}
 const raw={snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state:current,claims:[]},initial:current,
  pendingCommands:[pending,{command:{type:'obsolete'},nowMs:0},pending],attempt}
 const out=decodeCache(raw)
 expect(out.pendingCommands).toEqual([pending,pending]);expect(out.attempt?.count).toBe(1)
 expect(out.attempt?.payload).toEqual(attempt.payload);expect(out.attempt?.key).toBe(attempt.key);expect(out.attempt?.eventAt).toBe(attempt.eventAt)
 expect(out.notice).toContain('Часть несинхронизированных')
 expect(decodeCache(JSON.parse(JSON.stringify(out)))).toEqual(out)
 const emptyPrefix=decodeCache({...raw,attempt:{...attempt,count:1},pendingCommands:[{command:{type:'obsolete'},nowMs:0},pending]})
 expect(emptyPrefix.attempt?.count).toBe(0);expect(emptyPrefix.pendingCommands).toEqual([pending])
 expect(decodeCache(JSON.parse(JSON.stringify(emptyPrefix))).attempt).toEqual(emptyPrefix.attempt)
 expect(()=>decodeCache({...raw,initial:{}})).toThrow()
 expect(()=>decodeCache({...raw,snapshot:{...raw.snapshot,state:{}}})).toThrow()
})
