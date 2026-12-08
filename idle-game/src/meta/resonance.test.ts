import { normalizeBattleSpeed } from './battle-tempo'
import { enemyTeam } from './campaign'
import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,effectiveHeroLevel,heroDefinition,heroStats,migrateEnvelope,playerTeam,replayCampaignBattle,resonanceCap,resonanceUpgrade,teamPower,zeroInvestment,type Command,type SaveState } from './index'

function state(){
  const s=createInitialState(42,0)
  s.squad=['seira','kaeli','lyra','mia','oriel']
  for(const [id,level,stars] of [['seira',50,4],['kaeli',40,3],['lyra',60,5],['mia',30,1],['oriel',55,3],['runa',45,3]] as const){
    s.heroes[id]={level,stars,breakthroughs:[],invested:zeroInvestment()}
  }
  return s
}

function run(s:SaveState,cmd:Command){
  const result=applyCommand(s,cmd,0)
  if(!result.ok)throw Error(result.error)
  return result.value.state
}

it('unlocks upon reaching chapter 25, uses the fifth owned level and retains it after roster changes',()=>{
  const s=state()
  s.campaign={chapter:24,stage:20}
  s.maxReachedChapter=24
  expect(resonanceUpgrade(s,1)).toBeNull()
  expect(applyCommand(s,{type:'resonance-upgrade',levels:1},0)).toEqual({ok:false,error:'INVALID_COMMAND'})

  // Keep the real campaign and battle logic. Scale the enemy down for this unlock fixture.
  const config={...economyConfig,campaign:{...economyConfig.campaign,enemyLevelLog:0,enemyLevelLinear:0}}
  const result=applyCommand(s,{type:'battle-resolve',chapter:24,stage:20,seed:s.campaignRng},0,config)
  if(!result.ok)throw Error(result.error)
  const unlocked=result.value.state
  expect(unlocked.campaign).toEqual({chapter:25,stage:1})
  expect(unlocked.resonanceLevel).toBe(40)
  expect(run(unlocked,{type:'squad-set',slots:[null,null,null,null,null]}).resonanceLevel).toBe(40)
  expect(unlocked.lastBattle?.teamA.map(u=>u.level)).toEqual([50,40,60,30,55])
  expect(s.resonanceLevel).toBeNull()
})

it('initializes unlocked old saves and keeps locked old saves at null',()=>{
  const {resonanceLevel,...s}=state()
  expect(resonanceLevel).toBeNull()
  for(const [chapter,level] of [[24,null],[25,40]] as const){
    const old={...s,maxReachedChapter:chapter,schemaVersion:13}
    const result=migrateEnvelope({schemaVersion:13,savedAtMs:0,data:old},24)
    expect(result).toEqual({ok:true,value:{schemaVersion:24,savedAtMs:0,data:{...old,schemaVersion:24,safe:createInitialState(old.sessionSeed,0).safe,factionChest:createInitialState(old.sessionSeed,0).factionChest,towerConsolationsToday:0,bonusBoards:{},resonanceLevel:level,chest:{...old.chest,history:[]}}}})
  }
})

it('counts owned, max-star and extra max-star SSR contributions once per heroine',()=>{
  const s=state()
  expect(resonanceCap(s)).toEqual({base:100,collection:6,maxStars:8,maxSsr:3,cap:117})
  s.heroes.oriel!.stars++
  expect(resonanceCap(s).cap).toBe(119)
  delete s.heroes.lyra
  expect(resonanceCap(s).cap).toBe(113)
})

it('charges the same rounded costs for a batch as individual purchases and stops at the cap',()=>{
  let s=state()
  s.maxReachedChapter=25;s.resonanceLevel=40
  const quote=resonanceUpgrade(s,1)!
  expect(quote).toEqual({target:41,levels:1,cost:economyConfig.resonance.prices,affordable:false})
  expect(applyCommand(s,{type:'resonance-upgrade',levels:10},0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  for(const key of Object.keys(s.balances) as Array<keyof typeof s.balances>)s.balances[key]=1e12
  let singles=s
  for(let i=0;i<10;i++)singles=run(singles,{type:'resonance-upgrade',levels:1})
  const batch=run(s,{type:'resonance-upgrade',levels:10})
  expect(batch.balances).toEqual(singles.balances)
  expect(batch.resonanceLevel).toBe(50)
  s={...s,resonanceLevel:115}
  expect(resonanceUpgrade(s,10)?.levels).toBe(2)
  s=run(s,{type:'resonance-upgrade',levels:10})
  expect(s.resonanceLevel).toBe(117)
  expect(resonanceUpgrade(s,1)).toBeNull()
})

it('applies max of personal level and Resonance only in the squad and snapshots deterministic combat',()=>{
  const s=state()
  s.maxReachedChapter=25;s.resonanceLevel=52
  expect(effectiveHeroLevel(s,'lyra')).toBe(60)
  expect(effectiveHeroLevel(s,'mia')).toBe(52)
  expect(effectiveHeroLevel(s,'runa')).toBe(45)
  s.resonanceLevel=108
  const team=playerTeam(s)
  expect(team.map(u=>u.level)).toEqual([108,108,108,108,108])
  expect(team[3]?.stats).toEqual(heroStats(heroDefinition('mia')!,{...s.heroes.mia!,level:108}))
  expect(teamPower(team)).toBeGreaterThan(teamPower(playerTeam({...s,resonanceLevel:null,towerFloor:0,towerWinsToday:0,towerDay:null})))
  const command={type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng} as const
  const played=run(s,command)
  expect(played.lastBattle?.teamA).toEqual(normalizeBattleSpeed(team,enemyTeam(1,1)).teamA)
  expect(run(s,command)).toEqual(played)
  expect(replayCampaignBattle(played.lastBattle!).winner).toBe(played.lastBattle?.winner)
  expect(s.heroes.mia?.level).toBe(30)
})
