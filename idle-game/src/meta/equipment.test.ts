import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,initialEquipment,equipmentBonus,equipmentLevelCap,equipmentRefinement,migrateEnvelope,equipmentWeights,rollEquipment,equipmentUpgradeCost,salvageValue,equipmentStats,equipmentOwner,equippedItem,heroDefinition,heroStats,zeroInvestment,playerTeam,teamPower,teamFaction,replayCampaignBattle,type EquipmentItem,type SaveState,type Command } from './index'
const H=3600000
const run=(s:SaveState,cmd:Command,now=0)=>{
 const r=applyCommand(s,cmd,now)
 if(!r.ok)throw Error(r.error)
 return r.value.state
}
const item=(id:number,slot:EquipmentItem['slot']='weapon',rarity:EquipmentItem['rarity']='common',level=0):EquipmentItem=>({id:'eq-'+id,slot,rarity,level,tier:0,investedXp:0,...(rarity==='legendary'||rarity==='mythic'?{faction:'aurora' as const}:{})})
const state=()=>{
 const s=createInitialState(42,0)
 for(const id of ['seira','kaeli','lyra','mia','oriel'])s.heroes[id]={level:100,stars:5,breakthroughs:[],invested:zeroInvestment()}
 s.squad=['seira','kaeli','lyra','mia','oriel']
 return s
}
const put=(s:SaveState,items:EquipmentItem[])=>{s.equipment.items=items;s.equipment.serial=Math.max(...items.map(i=>Number(i.id.slice(3))),0);return s}
it('applies linear rarity, booster half and faction premiums before the team bonus',()=>{
 for(const [r,v] of Object.entries(economyConfig.equipment.base)){
  const rarity=r as EquipmentItem['rarity']
  const i=item(1,'weapon',rarity)
  expect(equipmentBonus(i,'forge')).toBeCloseTo(v)
  expect(equipmentBonus({...i,level:10},'forge')).toBeCloseTo(v*2)
  expect(equipmentBonus({...i,slot:'booster',level:10},'forge')).toBeCloseTo(v)
  if(i.faction)expect(equipmentBonus({...i,level:10},'aurora')).toBeCloseTo(v*2*1.3)
 }
 let s=put(state(),[item(1,'weapon','legendary',10),item(2,'armor','rare'),item(3,'shield','epic'),item(4,'booster','mythic',10)])
 const base=heroStats(heroDefinition('seira')!,s.heroes.seira!)
 for(const id of ['eq-1','eq-2','eq-3','eq-4'])s=run(s,{type:'equip',heroId:'seira',itemId:id})
 const stats=equipmentStats(base,s,'seira')
 expect(stats.attack).toBeCloseTo(base.attack*1.416)
 expect(stats.defense).toBeCloseTo(base.defense*1.07)
 expect(stats.hp).toBeCloseTo(base.hp*1.11)
 expect(stats.attackSpeed).toBeCloseTo(base.attackSpeed*1.286)
 const team=playerTeam(s)
 expect(team[0]!.stats).toEqual(stats)
 expect(teamFaction(team)).toBe(.20)
 const raw=team.reduce((n,u)=>n+u.stats.hp/10+u.stats.attack*2*(1+(u.equipmentSpeedBonus??0))+u.stats.defense*1.5,0)
 expect(teamPower(team)).toBe(Math.round(raw*1.2))
 expect(teamPower(team)).toBeGreaterThan(teamPower(playerTeam(state())))
})
it('rolls the configured chapter bands with seeded statistical tolerances and independent faction draws',()=>{
 for(const chapter of [1,3,4,9,10,14,15,29,30,50,70,100]){
  const e=initialEquipment(chapter),weights=equipmentWeights(chapter),counts=[0,0,0,0,0],factions:Record<string,number>={}
  expect(weights.reduce((a,b)=>a+b,0)).toBeCloseTo(100)
  const rarities=['common','rare','epic','legendary','mythic']
  for(let i=0;i<20000;i++){
   const x=rollEquipment(e,chapter);counts[rarities.indexOf(x.rarity)]!++
   if(x.faction)factions[x.faction]=(factions[x.faction]??0)+1
   expect(Boolean(x.faction)).toBe(x.rarity==='legendary'||x.rarity==='mythic')
  }
  weights.forEach((w,i)=>expect(Math.abs(counts[i]!/200-w)).toBeLessThan(1.5))
  if(chapter>=30)expect(Object.keys(factions)).toHaveLength(4)
 }
 expect(equipmentWeights(29)).toEqual([25.8,40,27,7.2,0])
 expect(equipmentWeights(100)).toEqual([16,35,33,10,6])
},15000)
it('guarantees boss drops only on first clear; battle receipts survive transfers and AFK',()=>{
 const s=state();s.campaign={chapter:1,stage:5}
 const cmd={type:'battle-resolve',chapter:1,stage:5,seed:s.campaignRng} as const
 let won=run(s,cmd)
 expect(won.lastBattle?.firstClear).toBe(true)
 expect(won.equipment.items).toHaveLength(1)
 expect(run(s,cmd)).toEqual(won)
 const rng=won.equipment.rng
 const repeat=run(won,{...cmd,seed:won.campaignRng})
 expect(repeat.equipment.rng).toBe(rng);expect(repeat.equipment.items).toEqual(won.equipment.items)
 won=run(won,{type:'equip',heroId:'seira',itemId:won.equipment.items[0]!.id})
 won.campaign={chapter:1,stage:20}
 const fought=run(won,{type:'battle-resolve',chapter:1,stage:20,seed:won.campaignRng})
 expect(fought.lastBattle?.firstClear).toBe(true)
 expect(['epic','legendary','mythic']).toContain(fought.equipment.battleDrops.at(-1)!.item.rarity)
 const receipt=fought.lastBattle!,log=replayCampaignBattle(receipt)
 const collected=run(fought,{type:'COLLECT_AFK'},8*H)
 expect(collected.equipment.battleDrops).toEqual(fought.equipment.battleDrops)
 expect(replayCampaignBattle(collected.lastBattle!)).toEqual(log)
 const high=state();high.campaign={chapter:20,stage:20};high.maxReachedChapter=20
 // Guarantee by pure drop helper tested separately, independent of fight outcome.
 const e=initialEquipment(1)
 for(let i=0;i<100;i++)expect(['legendary','mythic']).toContain(rollEquipment(e,20,'legendary').rarity)
 expect(fought.rng).toEqual(s.rng)
})
it('credits one item per eight actual stored hours; keeps remainder and caps offline storage',()=>{
 const s=createInitialState(5,0)
 const first=run(s,{type:'COLLECT_AFK'},5*H)
 expect(first.equipment.items).toHaveLength(0)
 expect(first.equipment.afkHours).toBeCloseTo(5)
 const second=run(first,{type:'COLLECT_AFK'},8*H)
 expect(second.equipment.items).toHaveLength(1)
 expect(second.equipment.afkHours).toBeCloseTo(0)
 expect(run(second,{type:'COLLECT_AFK'},8*H).equipment.items).toHaveLength(1)
 const capped=run(second,{type:'COLLECT_AFK'},48*H)
 expect(capped.equipment.items).toHaveLength(2)
 expect(capped.equipment.afkHours).toBeCloseTo(4)
 expect(s.equipment.items).toHaveLength(0)
})
it('upgrades with exact prices, returns 80 percent experience only and refuses equipped dismantling',()=>{
 let s=put(state(),[item(1),item(2,'weapon','rare')])
 s.balances.credits=100000;s.equipment.equipXp=100000
 const first=equipmentUpgradeCost(s.equipment.items[0]!)!
 expect(first).toEqual({equipXp:100,credits:200})
 s=run(s,{type:'upgrade-equipment',itemId:'eq-1'})
 expect(s.equipment.equipXp).toBe(99900);expect(s.balances.credits).toBe(99800)
 const second={equipXp:Math.ceil(100*economyConfig.equipment.xpGrowth),credits:Math.ceil(200*economyConfig.equipment.creditGrowth)}
 expect(equipmentUpgradeCost(s.equipment.items[0]!)).toEqual(second)
 s=run(s,{type:'upgrade-equipment',itemId:'eq-1'})
 const salvage=30+Math.floor((100+second.equipXp)*.8)
 expect(salvageValue(s.equipment.items[0]!)).toBe(salvage)
 s=run(s,{type:'equip',heroId:'seira',itemId:'eq-1'})
 expect(applyCommand(s,{type:'dismantle',ids:['eq-1','eq-2']},0).ok).toBe(false)
 s=run(s,{type:'equip',heroId:'kaeli',itemId:'eq-1'})
 expect(equippedItem(s,'seira','weapon')).toBeUndefined();expect(equipmentOwner(s,'eq-1')).toBe('kaeli')
 s=run(s,{type:'unequip',heroId:'kaeli',slot:'weapon'})
 const balance=s.balances.credits,xp=s.equipment.equipXp
 s=run(s,{type:'dismantle',ids:['eq-1','eq-2']})
 expect(s.equipment.items).toHaveLength(0);expect(s.equipment.equipXp).toBe(xp+salvage+90);expect(s.balances.credits).toBe(balance)
 expect(equipmentUpgradeCost(item(3,'weapon','mythic',30))).toBeNull()
})
it('best squad equips unique items, prefers matching faction and ignores absent heroes',()=>{
 const s=put(state(),[item(1,'weapon','legendary',10),item(2,'weapon','rare'),item(3,'shield','mythic'),item(4,'booster','epic')])
 const next=run(s,{type:'equip-best-squad'})
 const ids=Object.values(next.equipment.equipped).flatMap(slots=>Object.values(slots))
 expect(new Set(ids).size).toBe(ids.length);expect(ids.sort()).toEqual(['eq-1','eq-2','eq-3','eq-4'])
 expect(teamPower(playerTeam(next))).toBeGreaterThan(teamPower(playerTeam(s)))
 expect(run(next,{type:'equip-best-squad'}).equipment.equipped).toEqual(next.equipment.equipped)
})
it('full inventory salvages incoming common with notification; rare guaranteed drops preserve free common space',()=>{
 const config={...economyConfig,equipment:{...economyConfig.equipment,maxItems:2,rarityBands:[{chapter:1,weights:[100,0,0,0,0]}]}}
 const s=put(state(),[item(1),item(2)])
 const r=applyCommand(s,{type:'COLLECT_AFK'},8*H,config)
 if(!r.ok)throw Error(r.error)
 expect(r.value.state.equipment.items).toHaveLength(2)
 expect(r.value.state.equipment.equipXp).toBe(30)
 expect(r.value.state.equipment.lastDrops[0]).toMatchObject({salvaged:true,equipXp:30})
 const boss=put(state(),[item(1),item(2)]);boss.campaign={chapter:1,stage:20}
 const b=applyCommand(boss,{type:'battle-resolve',chapter:1,stage:20,seed:boss.campaignRng},0,config)
 if(!b.ok)throw Error(b.error)
 expect(b.value.state.equipment.items.some(i=>i.rarity==='epic')).toBe(true)
 expect(b.value.state.equipment.items).toHaveLength(2)
})
it('daily login gives 50 once per logical day, resets at 04:00 EKB and rejects rollback',()=>{
 const boundary=31*24*H+23*H
 const s=createInitialState(7,0)
 const a=run(s,{type:'daily-login'},boundary-1)
 expect(a.balances.crystals).toBe(50)
 expect(applyCommand(a,{type:'daily-login'},boundary-1).ok).toBe(false)
 const b=run(a,{type:'daily-login'},boundary)
 expect(b.balances.crystals).toBe(100)
 expect(applyCommand(b,{type:'daily-login'},boundary-1).ok).toBe(false)
 expect(s.lastDailyLogin).toBeNull()
})

it('best heroine uses only free gear, respects faction, keeps stronger and equal slots',()=>{
 let s=put(state(),[item(1,'weapon','mythic',10),item(2,'weapon','legendary',5),{...item(3,'weapon','mythic'),faction:'forge'},item(4,'armor','epic',10),item(5,'armor','epic',10),item(6,'shield','rare'),item(7,'booster','common'),item(8,'armor','rare')])
 s=run(s,{type:'equip',heroId:'kaeli',itemId:'eq-1'})
 s=run(s,{type:'equip',heroId:'seira',itemId:'eq-4'})
 s=run(s,{type:'equip',heroId:'mia',itemId:'eq-6'})
 const snapshot=structuredClone(s),next=run(s,{type:'equip-best-hero',heroId:'seira'})
 expect(next.equipment.equipped.seira).toEqual({weapon:'eq-2',armor:'eq-4',booster:'eq-7'})
 expect(next.equipment.equipped.kaeli).toEqual({weapon:'eq-1'})
 expect(next.equipment.equipped.mia).toEqual({shield:'eq-6'})
 expect(next.equipment.items).toEqual(s.equipment.items)
 expect(next.equipment.equipXp).toBe(s.equipment.equipXp)
 expect(next.balances).toEqual(s.balances)
 expect(s).toEqual(snapshot)
 expect(run(next,{type:'equip-best-hero',heroId:'seira'}).equipment.equipped).toEqual(next.equipment.equipped)
 expect(applyCommand(next,{type:'equip-best-hero',heroId:'echo'},0).ok).toBe(false)
})

it('applies the rarity caps and rounds both multiplied prices upward',()=>{
 const limits=[['common',5,1],['rare',10,1.5],['epic',15,2.5],['legendary',20,4],['mythic',30,7]] as const
 for(const [rarity,cap,factor] of limits){
  const gear=item(1,'armor',rarity,1)
  expect(equipmentLevelCap(gear)).toBe(cap)
  expect(equipmentUpgradeCost(gear)).toEqual({equipXp:Math.ceil(100*economyConfig.equipment.xpGrowth*factor),credits:Math.ceil(200*economyConfig.equipment.creditGrowth*factor)})
  expect(equipmentUpgradeCost({...gear,level:cap-1})).not.toBeNull()
  expect(equipmentUpgradeCost({...gear,level:cap})).toBeNull()
 }
})

it('refunds all removed v12 levels at their original prices and preserves the remaining investment',()=>{
 const s=state()
 const legacy={...s,schemaVersion:12,equipment:{...s.equipment,equipXp:100,items:[
  {id:'eq-1',slot:'weapon',rarity:'common',level:9},
  {id:'eq-2',slot:'armor',rarity:'legendary',level:6,faction:'aurora'},
 ]}}
 const result=migrateEnvelope({schemaVersion:12,savedAtMs:0,data:legacy})
 if(!result.ok)throw Error(result.error)
 const migrated=result.value.data as SaveState
 const cost=(from:number,to:number)=>Array.from({length:to-from},(_,i)=>Math.ceil(100*1.35**(from+i))).reduce((a,b)=>a+b,0)
 expect(migrated.equipment.items.map(i=>[i.level,i.tier,i.investedXp])).toEqual([[5,0,cost(0,5)],[6,0,cost(0,6)]])
 expect(migrated.equipment.equipXp).toBe(100+cost(5,9))
 expect(salvageValue(migrated.equipment.items[1]!)).toBe(1000+Math.floor(cost(0,6)*.8))
 expect(legacy.equipment.items[0]!.level).toBe(9)
})

it('spends each tier price and a free matching mythic, binding tier III through tier IV',()=>{
 let s=put(state(),[item(1,'weapon','mythic',29),...Array.from({length:4},(_,n)=>({...item(n+2,'weapon','mythic'),faction:'forge' as const})),item(6,'armor','mythic'),item(7,'weapon','legendary')])
 s.maxReachedChapter=40;s.equipment.equipXp=300000
 const cmd={type:'refine-equipment',itemId:'eq-1',sacrificeId:'eq-2',targetTier:1} as const
 expect(equipmentRefinement(s,s.equipment.items[0]!)).toBeNull()
 s.maxReachedChapter=41
 expect(applyCommand(s,cmd,0).ok).toBe(false)
 s.equipment.items[0]!.level=30
 for(const sacrificeId of ['eq-1','eq-6','eq-7'])expect(applyCommand(s,{...cmd,sacrificeId},0).ok).toBe(false)
 s=run(s,{type:'equip',heroId:'kaeli',itemId:'eq-2'})
 expect(applyCommand(s,cmd,0).ok).toBe(false)
 s=run(s,{type:'unequip',heroId:'kaeli',slot:'weapon'})
 expect(applyCommand({...s,equipment:{...s.equipment,equipXp:19999}},cmd,0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
 const base=equipmentBonus(s.equipment.items[0]!,'aurora')
 for(const [i,chapter] of [40,55,70,85].entries()){
  const tier=i+1,upgrade={...cmd,targetTier:tier,sacrificeId:'eq-'+(i+2)},price=20000*2**i
  s.maxReachedChapter=chapter
  expect(applyCommand(s,upgrade,0).ok).toBe(false)
  s.maxReachedChapter++
  if(tier===3){
   expect(applyCommand(s,upgrade,0).ok).toBe(false)
   s=run(s,{type:'equip',heroId:'seira',itemId:'eq-1'})
  }
  const before=s
  s=run(s,upgrade)
  expect(s.equipment.items.some(i=>i.id===upgrade.sacrificeId)).toBe(false)
  expect(s.equipment.equipXp).toBe(before.equipment.equipXp-price)
  expect(equipmentBonus(s.equipment.items[0]!,'aurora')).toBeCloseTo(base*1.15**tier)
  expect(s.equipment.items[0]).toMatchObject({level:30,tier,investedXp:20000*(2**tier-1)})
  if(tier===3){
   expect(s.equipment.items[0]?.boundHeroId).toBe('seira')
   s=run(s,{type:'unequip',heroId:'seira',slot:'weapon'})
   expect(applyCommand(s,{type:'equip',heroId:'kaeli',itemId:'eq-1'},0).ok).toBe(false)
   expect(equipmentOwner(run(s,{type:'equip-best-hero',heroId:'kaeli'}),'eq-1')).toBeUndefined()
   expect(equipmentOwner(run(s,{type:'equip-best-squad'}),'eq-1')).toBe('seira')
  }
 }
 expect(s.equipment.items[0]?.boundHeroId).toBe('seira')
 expect(equipmentRefinement(s,s.equipment.items[0]!)).toBeNull()
})
