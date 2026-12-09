import { initialEquipment } from './equipment'
import { expect,it } from 'vitest'
import { applyCommand,createInitialState,initialCrew,initialSummon,initialCampaign,initialNeurosync,migrateEnvelope,zeroAmounts,advanceProgress,legacyInitialBrain,type Command,type SaveStateV1,type SaveStateV2 } from './index'
const initial=createInitialState(42,0)
const cmd={type:'RECORD_PRACTICE',day:'1970-01-01',game:'stroop',round:{difficulty:10,q:.88,passedAntiAfk:true,durationMs:1000,interrupted:false}} satisfies Command
it('migrates a complete v1 save preserving every existing field',()=>{
  const {brain,training,zoneCounts,heroes,squad,shards,lastHeroResetDay,summonPity,wishlist,starterSummonUsed,summonRng,lastSummon,campaign,campaignRng,freeSummons,lastBattle,neurosync,chest,...rest}=initial
  void brain;void training;void zoneCounts;void heroes;void squad;void shards;void lastHeroResetDay;void summonPity;void wishlist;void starterSummonUsed;void summonRng;void lastSummon;void campaign;void campaignRng;void freeSummons;void lastBattle;void neurosync;void chest
  const old:SaveStateV1={...rest,schemaVersion:1,balances:{credits:123,heroXp:45,essence:6,crystals:7},bag:['credits','essence'],localClaims:{'sleep:1970-01-01':1}}
  const result=migrateEnvelope({schemaVersion:1,savedAtMs:12,data:old},24)
  expect(result).toEqual({ok:true,value:{schemaVersion:24,savedAtMs:12,data:{...old,schemaVersion:24,safe:createInitialState(old.sessionSeed,0).safe,factionChest:createInitialState(old.sessionSeed,0).factionChest,towerConsolationsToday:0,bonusBoards:{},brain:legacyInitialBrain(),training:null,zoneCounts:{},...initialCrew(),...initialSummon(old.sessionSeed),...initialCampaign(old.sessionSeed),neurosync:initialNeurosync(),chest:{points:0,log:{},history:[]},equipment:initialEquipment(old.sessionSeed),lastDailyLogin:null,resonanceLevel:null,towerFloor:0,towerWinsToday:0,towerDay:null}}})
})
it('records sessions without rewards; advances only puzzles RNG and staircase history',()=>{
  const a=applyCommand(initial,cmd,0)
  if(!a.ok)throw Error(a.error)
  expect(a.value.state.brain.stroop).toEqual({rank:1,difficulty:10,lastBand:'good',highStreak:0})
  expect(a.value.reward).toEqual(zeroAmounts())
  expect(a.value.claims).toEqual([])
  expect(a.value.sessions).toHaveLength(1)
  expect(a.value.state.rng).toEqual({...initial.rng,puzzles:a.value.state.rng.puzzles})
  expect(a.value.state.rng.puzzles).not.toBe(initial.rng.puzzles)
  const b=applyCommand(a.value.state,cmd,1)
  if(!b.ok)throw Error(b.error)
  expect(b.value.state.brain.stroop?.difficulty).toBe(13)
  expect(b.value.state.balances).toEqual(initial.balances)
  expect(b.value.sessions[0]?.id).not.toBe(a.value.sessions[0]?.id)
})
it('interrupted round neither creates a session nor changes state',()=>{
  const result=applyCommand(initial,{...cmd,round:{...cmd.round,interrupted:true}},123)
  expect(result).toEqual({ok:true,value:{noOp:true,state:initial,reward:zeroAmounts(),claims:[],sessions:[]}})
})

it('migrates real v2 brain records without resetting difficulty or lastBand',()=>{
  const {brain,training,zoneCounts,heroes,squad,shards,lastHeroResetDay,summonPity,wishlist,starterSummonUsed,summonRng,lastSummon,campaign,campaignRng,freeSummons,lastBattle,neurosync,chest,...rest}=initial
  void brain;void training;void zoneCounts;void heroes;void squad;void shards;void lastHeroResetDay;void summonPity;void wishlist;void starterSummonUsed;void summonRng;void lastSummon;void campaign;void campaignRng;void freeSummons;void lastBattle;void neurosync;void chest
  const old:SaveStateV2={...rest,schemaVersion:2,brain:{stroop:{difficulty:97,lastBand:'excellent'}}}
  expect(migrateEnvelope({schemaVersion:2,savedAtMs:0,data:old},24)).toEqual({ok:true,value:{schemaVersion:24,savedAtMs:0,data:{...old,schemaVersion:24,safe:createInitialState(old.sessionSeed,0).safe,factionChest:createInitialState(old.sessionSeed,0).factionChest,towerConsolationsToday:0,bonusBoards:{},training:null,zoneCounts:{},...initialCrew(),...initialSummon(old.sessionSeed),...initialCampaign(old.sessionSeed),neurosync:initialNeurosync(),chest:{points:0,log:{},history:[]},equipment:initialEquipment(old.sessionSeed),lastDailyLogin:null,resonanceLevel:null,towerFloor:0,towerWinsToday:0,towerDay:null,brain:{...legacyInitialBrain(),stroop:{rank:1,difficulty:97,lastBand:'excellent',highStreak:0}}}}})
})
it('promotes memory after three qualifying sessions and resets difficulty to 40',()=>{
  const state=createInitialState(42,0)
  state.brain.memory={rank:1,difficulty:90,lastBand:null,highStreak:0}
  const round={...cmd.round,rank:1,difficulty:90,q:.91}
  let progress=state.brain.memory
  progress=advanceProgress(progress,round,5);expect(progress.highStreak).toBe(1)
  progress=advanceProgress(progress,round,5);expect(progress.highStreak).toBe(2)
  expect(advanceProgress(progress,round,5)).toEqual({rank:2,difficulty:40,lastBand:null,highStreak:0})
  expect(advanceProgress(progress,{...round,passedAntiAfk:false},5).rank).toBe(2)
  expect(advanceProgress(progress,{...round,q:.89},5).highStreak).toBe(0)
  expect(advanceProgress(progress,{...round,difficulty:89},5).highStreak).toBe(0)
  expect(advanceProgress(progress,{...round,interrupted:true},5)).toEqual(progress)
  expect(advanceProgress({...progress,rank:5,difficulty:99},{...round,rank:5,q:1},5)).toMatchObject({rank:5,difficulty:100,highStreak:0})
  expect(advanceProgress(progress,round,1).rank).toBe(1)
})

it('accepts N-Back on existing v3 saves without a progress entry and promotes via the shared mechanism',()=>{
  const s=createInitialState(42,0)
  delete s.brain.nback
  const practice={...cmd,game:'nback',round:{...cmd.round,rank:1,q:1}}
  const a=applyCommand(s,practice,0)
  if(!a.ok)throw Error(a.error)
  expect(a.value.state.brain.nback).toEqual({rank:1,difficulty:15,lastBand:'excellent',highStreak:0})
  expect(a.value.sessions[0]?.game).toBe('nback')
  expect(a.value.reward).toEqual(zeroAmounts())
  const high={...a.value.state,brain:{...a.value.state.brain,nback:{rank:1,difficulty:95,lastBand:'excellent' as const,highStreak:2}}}
  const b=applyCommand(high,{...practice,round:{...practice.round,difficulty:95}},1)
  if(!b.ok)throw Error(b.error)
  expect(b.value.state.brain.nback).toEqual({rank:2,difficulty:40,lastBand:null,highStreak:0})
})

it('Stroop uses shared progression through ranks two to five without rewards',()=>{
  let s=createInitialState(42,0)
  for(let rank=1;rank<=5;rank++){
    s.brain.stroop={rank,difficulty:90,lastBand:null,highStreak:0}
    for(let i=0;i<3;i++){
      const difficulty=s.brain.stroop!.difficulty
      const a=applyCommand(s,{...cmd,round:{...cmd.round,rank,difficulty,q:1}},i)
      if(!a.ok)throw Error(a.error)
      expect(a.value.reward).toEqual(zeroAmounts())
      s=a.value.state
    }
    expect(s.brain.stroop).toMatchObject(rank<5?{rank:rank+1,difficulty:40,highStreak:0}:{rank:5,difficulty:100,highStreak:0})
  }
})

it('records the rank of the completed session, not the newly promoted rank',()=>{
  const state=createInitialState(42,0)
  state.brain.memory={rank:2,difficulty:95,lastBand:null,highStreak:2}
  const result=applyCommand(state,{...cmd,game:'memory',round:{...cmd.round,rank:2,difficulty:95,q:1}},0)
  if(!result.ok)throw Error(result.error)
  expect(result.value.sessions[0]).toMatchObject({rank:2,difficulty:95})
  expect(result.value.state.brain.memory?.rank).toBe(3)
})
