import { expect,it } from 'vitest'
import { calculateFactionBonus,next,type Faction } from '../core'
import { applyCommand,availableBeyond,cabinHeroIds,cabinScreenFacts,campaignReward,createInitialState,drawSummon,economyConfig,heroDefinition,isSummonOnly,playerTeam,replayCampaignBattle,towerReward,validWishlist } from './index'
import { beyondHeroes } from './beyond'
import { grant } from './heroes'
import { applyFactionChest,claimAdvent,factionChestSchedule,treeLevels } from './events'
import { grantItems } from './items'
it.each<[Faction[],number]>([
 [['aurora','aurora','aurora','beyond','beyond'],.2],
 [['forge','forge','beyond'],.1],
 [['beyond','beyond','beyond','beyond','beyond'],.2],
 [['aurora','aurora','nebula','nebula','beyond'],.1],
 [['aurora','abyss','forge','nebula','beyond'],0],
])('wildcard synergy for %j is %s',(factions,expected)=>expect(calculateFactionBonus(factions)).toBe(expected))
it('opens the five thresholds and gives SSR base stats times 1.10',()=>{
 expect(beyondHeroes.map(hero=>hero.chapter)).toEqual([21,31,41,51,61])
 for(const [index,hero] of beyondHeroes.entries()){
  expect(availableBeyond(hero.chapter-1)).toHaveLength(index)
  expect(availableBeyond(hero.chapter)).toHaveLength(index+1)
  const base=economyConfig.heroes.roles[hero.role],actual=heroDefinition(hero.id)!.baseStats,m=economyConfig.heroes.rarityMultiplier.SSR*1.10
  expect(actual).toEqual({hp:Math.round(base.hp*m),attack:Math.round(base.attack*m),defense:Math.round(base.defense*m),attackSpeed:base.attackSpeed*m})
 }
})
// Fixed seed whose first draw falls in [0.995,1). No rate simulation.
const beyondSeed=43
it('uses a deterministic Beyond roll, falls back to R before chapter 21, resets pity and keeps guarantee ordinary',()=>{
 expect(next(beyondSeed).value).toBeGreaterThanOrEqual(.995)
 const cursor={rng:beyondSeed,pity:8}
 const locked=drawSummon(cursor,[],economyConfig,undefined,20)
 expect(locked.hero.rarity).toBe('R')
 const opened=drawSummon(cursor,[],economyConfig,undefined,21)
 expect(opened.hero.id).toBe('zovushchaya');expect(opened.cursor.pity).toBe(0)
 expect(opened).toEqual(drawSummon(cursor,[],economyConfig,undefined,21))
 const all=drawSummon(cursor,[],economyConfig,undefined,61)
 expect(isSummonOnly(all.hero.id)).toBe(true)
 const forced=drawSummon({...cursor,pity:49},[],economyConfig,undefined,61)
 expect(forced.hero.rarity).toBe('SSR');expect(isSummonOnly(forced.hero.id)).toBe(false)
 const state=createInitialState(1,0);state.maxReachedChapter=21;state.summonRng=beyondSeed;state.balances.crystals=1000
 const result=applyCommand(state,{type:'summon-1'},0)
 expect(result.ok&&result.value.state.heroes.zovushchaya?.stars).toBe(1)
})
it.each(beyondHeroes.map(h=>[h.id]))('rejects %s from choice chest, SSR token, shard shop and dev grant',(id)=>{
 const state=createInitialState(1,0);state.chest.points=100000;state.inventory['ssr-token']=1;state.shards=999;state.wishlist=[id]
 expect(validWishlist([id])).toBe(false)
 for(const command of [{type:'claim-chest',heroId:id},{type:'open-item',itemId:'ssr-token',heroId:id},{type:'shard-buy',id},{type:'dev-grant-hero',id}] as const){
  expect(applyCommand(state,command,0).ok).toBe(false)
 }
 expect(grant(state,heroDefinition(id)!,economyConfig).ok).toBe(false)
 expect(state.heroes[id]).toBeUndefined()
})
it('faction chests cannot select Beyond and schedules and seasons stay ordinary',()=>{
 const event=factionChestSchedule(2026)[0]!,state=createInitialState(2,0)
 state.balances.crystals=100000
 expect(applyFactionChest(state,{type:'faction-chest-buy',eventId:event.id,index:0},event.id,economyConfig)).toBeUndefined()
 expect(Object.keys(state.heroes).every(id=>!isSummonOnly(id))).toBe(true)
 expect(factionChestSchedule(2026).every(e=>String(e.faction)!=='beyond')).toBe(true)
 expect(economyConfig.seasons.weekOrder.map(String)).not.toContain('beyond')
})
it('gifts and advent only issue inventory/resources; their SSR tokens still reject Beyond',()=>{
 const state=createInitialState(1,0)
 expect(claimAdvent(state,1,'2026-12-18',economyConfig)).toBe(true)
 const before=structuredClone(state.heroes)
 expect(grantItems(state,[{itemId:'gift',count:1,rewards:{resources:{credits:0,heroXp:0,essence:0,crystals:1},items:{'ssr-token':1},equipment:[]}}])).toBe(true)
 const opened=applyCommand(state,{type:'open-gifts'},0)
 expect(opened.ok&&opened.value.state.heroes).toEqual(before)
})
it('tree, campaign and tower rewards have no hero grant; only items can lead to SSR picker',()=>{
 for(const reward of treeLevels){expect(Object.keys(reward).sort()).toEqual(['crystals','items','lights']);expect(Object.keys(reward.items).every(id=>!isSummonOnly(id))).toBe(true)}
 expect(Object.keys(campaignReward(1,1)).sort()).toEqual(['credits','crystals','essence','heroXp'])
 expect(Object.keys(towerReward(1,1)).every(key=>!['heroId','heroes'].includes(key))).toBe(true)
})
it('filters cabin UI/facts, snapshots owned SSR outside squad and replays without collection changes',()=>{
 const state=createInitialState(1,0),hero={level:10,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.heroes={zovushchaya:structuredClone(hero),sadovnitsa:structuredClone(hero),lyra:structuredClone(hero)}
 state.squad=[null,null,'zovushchaya',null,null]
 expect(cabinHeroIds(Object.keys(state.heroes))).toEqual(['lyra'])
 expect(cabinScreenFacts(state,null,0).ownedHeroes).toEqual(['lyra'])
 const team=playerTeam(state),pool=team[0]?.reinforcements
 expect(pool?.map(h=>h.heroId)).toEqual(['lyra','sadovnitsa'])
 expect(pool?.some(h=>h.heroId==='zovushchaya')).toBe(false)
 const receipt={seed:10,teamA:team,teamB:[{...team[0]!,id:'B-0',heroId:'mia',reinforcements:undefined}],neuroSync:1,attackMultiplier:1,startingEnergy:100,skillRules:'rarity' as const}
 expect(replayCampaignBattle(receipt)).toEqual(replayCampaignBattle(JSON.parse(JSON.stringify(receipt))))
 delete state.heroes.lyra;delete state.heroes.sadovnitsa
 expect(replayCampaignBattle(receipt)).toEqual(replayCampaignBattle(receipt))
})
it('actual five heroine definitions execute their engine effects, including four sleep healing ticks',async()=>{
 const { simulateBattle }=await import('../engines')
 const { battleUnit }=await import('./battle')
 const { defaultBattleRules }=await import('../core')
 const rules={...defaultBattleRules,limitMs:5100,faction:{minCount:99,fullCount:99,bonus:0,fullBonus:0}}
 const singer=battleUnit('poyushchaya',1,1,'singer');singer.stats={hp:1000,attack:0,defense:0,attackSpeed:1};singer.energy=100
 const ally={...battleUnit('sadovnitsa',1,1,'ally'),skills:{ult:[],passive:[]},stats:{hp:1000,attack:0,defense:0,attackSpeed:0}}
 const foe={...battleUnit('mia',1,1,'foe'),stats:{hp:100000,attack:0,defense:0,attackSpeed:0},skills:{ult:[],passive:[{trigger:'always' as const,effects:[{kind:'damage' as const,target:'allEnemies' as const,amount:.5,scale:'maxHp' as const}]}]}}
 const result=simulateBattle({units:[singer,ally]},{units:[foe,{...foe,id:'foe2',skills:{ult:[],passive:[]}}]},17,rules)
 expect(result.events.filter(e=>e.type==='heal'&&e.sourceId==='singer'&&e.targetId==='ally').map(e=>[e.tMs,e.amount])).toEqual([[2000,40],[3000,40],[4000,40],[5000,40]])
 const architect=battleUnit('zodchaya',1,1,'architect')
 const shielded=simulateBattle({units:[architect,ally]},{units:[{...foe,skills:{ult:[],passive:[]}}]},17,rules)
 expect(shielded.events.find(e=>e.type==='shield'&&e.sourceId==='architect'&&e.targetId==='ally')?.amount).toBeCloseTo(architect.stats.hp*.10)
 expect(heroDefinition('sadovnitsa')!.skills!.ult[0]).toMatchObject({kind:'rescue',amount:.50,fallbackHeal:.30,revive:true})
 expect(heroDefinition('zovushchaya')!.skills!.ult[0]).toMatchObject({kind:'summonHero',durationMs:8000})
 expect(heroDefinition('bezymyannaya')!.skills!.ult[0]).toMatchObject({kind:'repeatUlt',amount:.80,fallbackDamage:2.50})
})
