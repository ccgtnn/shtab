import { expect,it } from 'vitest'
import { applyCommand,createInitialState,compartmentEffect,shipBattleBonuses,heroLevelCost,heroBreakthroughCost,neurosyncBonus,campaignReward,replayCampaignBattle,playerTeam,teamPower,teamFaction,economyConfig,afkRate,storageHours,zeroAmounts,type Command,type SaveState,type CompartmentId } from './index'
const day='1970-01-01'
const run=(s:SaveState,cmd:Command)=>{
  const r=applyCommand(s,cmd,0)
  if(!r.ok)throw Error(r.error)
  return r.value
}
const strong=()=>{
  const s=createInitialState(42,0)
  for(const id of ['seira','gretta','lyra','mia','selena'])s.heroes[id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
  s.squad=['seira','gretta','lyra','mia','selena']
  return s
}
it('all seven effects interpolate exactly at levels 1, 18, 35',()=>{
  const expected:Record<CompartmentId,number[]>={bridge:[0,.25,.5],synchronizer:[.15,.2,.25],armory:[0,.075,.15],cabins:[0,.1,.2],reactor:[0,15,30],storage:[12,30,48],engines:[4,5,6]}
  for(const [id,values] of Object.entries(expected))for(const [i,level] of [1,18,35].entries()){
    expect(compartmentEffect(id as CompartmentId,level)).toBeCloseTo(values[i]!)
    const s=createInitialState(42,0);s.compartments.storage=level;s.compartments.engines=level
    expect(storageHours(s,economyConfig)).toBeCloseTo(expected.storage[i]!)
    expect(afkRate(s,economyConfig)).toBeCloseTo(expected.engines[i]!)
  }
})
it('cabins discount applies before existing ceil; reset returns only actual paid resources',()=>{
  let s=createInitialState(42,0)
  s.heroes.mia={level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
  s.balances={credits:1000,heroXp:1000,essence:100,crystals:0}
  s.compartments.cabins=35
  expect(heroLevelCost(s,s.heroes.mia!)).toEqual({heroXp:223,credits:150,essence:0})
  const original={...s.balances}
  s=run(s,{type:'hero-level-up',id:'mia'}).state
  expect(s.heroes.mia?.invested).toEqual({heroXp:223,credits:150,essence:0})
  expect(s.balances.credits).toBe(850)
  s.compartments.cabins=18
  const cost=heroLevelCost(s,s.heroes.mia!)
  expect(cost).toEqual({heroXp:264,credits:177,essence:0})
  s=run(s,{type:'hero-level-up',id:'mia'}).state
  expect(s.heroes.mia?.invested).toEqual({heroXp:487,credits:327,essence:0})
  s.compartments.cabins=35
  expect(run(s,{type:'hero-reset',id:'mia'}).state.balances).toEqual(original)
  expect(heroBreakthroughCost(s,{...s.heroes.mia!,level:10})).toEqual(heroBreakthroughCost({...s,compartments:{...s.compartments,cabins:1}},{...s.heroes.mia!,level:10}))
})
it('bridge awards only rounded campaign crystals on first clear, other currencies unchanged',()=>{
  const s=strong();s.compartments.bridge=18
  expect(campaignReward(1,1,economyConfig,18).crystals).toBe(13)
  expect(campaignReward(1,5,economyConfig,18).crystals).toBe(38)
  expect(campaignReward(1,20,economyConfig,35).crystals).toBe(75)
  const r=run(s,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng})
  expect(r.reward).toEqual({...campaignReward(1,1),crystals:13})
  expect(r.state.lastBattle?.reward.crystals).toBe(13)
  expect(run(r.state,{type:'battle-resolve',chapter:1,stage:1,seed:r.state.campaignRng}).reward).toEqual(zeroAmounts())
})
it('synchronizer raises ceiling without changing stored q; day expiry unchanged',()=>{
  const s=createInitialState(42,0);s.neurosync={day,bestQ:.8}
  for(const [level,bonus] of [[1,.12],[18,.16],[35,.2]] as const){
    s.compartments.synchronizer=level
    expect(neurosyncBonus(s,day)).toBeCloseTo(bonus)
  }
  expect(s.neurosync.bestQ).toBe(.8)
  expect(neurosyncBonus(s,'1970-01-02')).toBe(0)
})
it('ship battle bonuses change only allied attack and starting energy, logs reproduce after upgrades',()=>{
  const s=strong(),cmd={type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng} as const
  const plain=run(s,cmd).state.lastBattle!
  s.compartments.armory=35;s.compartments.reactor=35;s.compartments.synchronizer=35;s.neurosync={day,bestQ:1}
  expect(shipBattleBonuses(s)).toEqual({attackMultiplier:1.15,startingEnergy:30})
  const state=run(s,cmd).state,battle=state.lastBattle!
  expect(battle).toMatchObject({seed:plain.seed,attackMultiplier:1.15,startingEnergy:30,neuroSync:1.25})
  const log=replayCampaignBattle(battle),base=replayCampaignBattle(plain)
  expect(log).not.toEqual(base)
  expect(log).toEqual(replayCampaignBattle(JSON.parse(JSON.stringify(battle))))
  expect(log.winner).toBe(battle.winner);expect(log.durationMs).toBe(battle.durationMs)
  expect(log.events.filter(e=>e.tMs===0&&e.type==='energy'&&e.targetId?.startsWith('A-')).map(e=>e.energy)).toEqual([30,30,30,30,30])
  expect(log.events.find(e=>e.tMs===0&&e.targetId==='B-0')?.energy).toBe(0)
  expect(log.events.find(e=>e.tMs===0&&e.targetId==='B-0')?.maxHp).toBe(base.events.find(e=>e.tMs===0&&e.targetId==='B-0')?.maxHp)
  // Damage events record actual HP lost: avoid a one-shot cap in this isolated comparison.
  const durable={...plain,teamB:plain.teamB.map(u=>({...u,stats:{...u.stats,hp:u.stats.hp*100}}))}
  const attackBase=replayCampaignBattle(durable),attackOnly=replayCampaignBattle({...durable,attackMultiplier:1.15})
  expect(attackOnly.events.find(e=>e.tMs===0&&e.targetId==='A-0')?.maxHp).toBe(attackBase.events.find(e=>e.tMs===0&&e.targetId==='A-0')?.maxHp)
  const firstDamage=(r:typeof base)=>r.events.find(e=>e.type==='damage'&&e.sourceId?.startsWith('A-'))
  expect(firstDamage(attackOnly)?.amount).toBeGreaterThan(firstDamage(attackBase)?.amount??0)
  const team=playerTeam(s)
  const raw=team.reduce((n,u)=>n+u.stats.hp/10+u.stats.attack*1.15*2+u.stats.defense*1.5,0)
  expect(teamPower(team,economyConfig,1.25,1.15)).toBe(Math.round(raw*(1+teamFaction(team))*1.25))
  state.compartments.armory=1;state.compartments.reactor=1;state.neurosync={day:null,bestQ:0}
  expect(replayCampaignBattle(state.lastBattle!)).toEqual(log)
})
it('bridge uses the specified round results at levels 1, 5 and 35',()=>{
 expect([1,5,20].map(stage=>campaignReward(1,stage,economyConfig,1).crystals)).toEqual([10,30,50])
 expect(campaignReward(1,1,economyConfig,5).crystals).toBe(11)
 expect([1,5,20].map(stage=>campaignReward(1,stage,economyConfig,35).crystals)).toEqual([15,45,75])
})
