import { expect,it } from 'vitest'
import { applyCommand,createInitialState,globalStage,enemyCount,enemyTeam,enemyGrowth,campaignReleaseGrowth,teamPower,teamFaction,chapterLocation,campaignAfkMultiplier,campaignReward,afkRate,economyConfig,replayCampaignBattle,zeroAmounts,type SaveState,type Command } from './index'
import type { Squad } from '../core'
const run=(s:SaveState,cmd:Command,now=0)=>{
  const r=applyCommand(s,cmd,now)
  if(!r.ok)throw Error(r.error)
  return r.value
}
const strong=()=>{
  let s=createInitialState(42,0)
  for(const id of ['seira','gretta','lyra','mia','selena']){
    const r=applyCommand(s,{type:'dev-grant-hero',id},0,economyConfig,undefined,true)
    if(!r.ok)throw Error(r.error)
    s=r.value.state
    s.heroes[id]!.level=100;s.heroes[id]!.stars=5
  }
  return run(s,{type:'squad-set',slots:['seira','gretta','lyra','mia','selena']}).state
}
const fight=(s:SaveState,chapter=s.campaign.chapter,stage=s.campaign.stage,now=0)=>run(s,{type:'battle-resolve',chapter,stage,seed:s.campaignRng},now)
it('stages are deterministic, level follows g and early lineup sizes are correct',()=>{
  expect(globalStage(10,20)).toBe(200)
  expect([1,2,3,4,5,20].map(s=>enemyCount(1,s))).toEqual([1,2,3,4,5,5])
  expect(enemyCount(2,1)).toBe(5)
  expect(enemyTeam(10,20).every(u=>u.level===66)).toBe(true)
  expect(enemyTeam(1,1)[0]!.level).toBe(1)
  expect(enemyTeam(1,20)[0]!.level).toBe(6)
  const team=enemyTeam(2,7)
  expect(team).toEqual(enemyTeam(2,7))
  expect(team.map(u=>u.position)).toEqual(['front','front','back','back','back'])
  expect(new Set(team.map(u=>u.heroId)).size).toBe(5)
})
it('boosts one enemy at each boss stage, chapter boss gets approved name and cyclic ult',()=>{
  for(const stage of [5,10,15]){
    const units=enemyTeam(2,stage)
    expect(units[0]!.bossName).toBe('Элитный противник')
    expect(units[0]!.scale/units[1]!.scale).toBeCloseTo(economyConfig.campaign.stageBossScale)
    expect(units.slice(1).every(u=>u.scale===units[1]!.scale)).toBe(true)
  }
  const team=enemyTeam(1,20)
  expect(team[0]).toMatchObject({bossName:'Капитан рейдеров',bossId:'aurora-harbor',ultimateHeroId:'lyra'})
  expect(enemyTeam(2,20)[0]?.ultimateHeroId).toBe('seira')
  expect(team[0]!.scale/team[1]!.scale).toBeCloseTo(1.3)
  const normal=enemyTeam(1,19)
  expect(normal.every(u=>u.scale===normal[0]!.scale&&!u.bossName)).toBe(true)
})
it('loops all 20 locations after act II and preserves endless enemy strength',()=>{
  expect(chapterLocation(11).id).toBe('liara-spires')
  expect(chapterLocation(20)).toMatchObject({id:'architects-prison',loop:0,hue:0})
  expect(chapterLocation(21)).toMatchObject({id:'aurora-harbor',name:'Пристань Авроры — Эхо Разлома',loop:1,hue:35})
  expect(chapterLocation(41)).toMatchObject({id:'aurora-harbor',loop:2,hue:70})
  const original={...economyConfig,campaign:{...economyConfig.campaign,releaseGrowthBonus:0}}
  for(const [chapter,power] of [[1,4487],[10,15305],[11,16041],[20,21297],[21,21789],[41,43954]] as const){
    const before=enemyTeam(chapter,20,original),growth=campaignReleaseGrowth(globalStage(chapter,20))
    expect(teamPower(before)).toBe(power)
    // Scale the unrounded fixture stats, then round power once, as in the game.
    const expected=before.map(unit=>({...unit,scale:unit.scale*growth,stats:{
      hp:unit.stats.hp*growth,attack:unit.stats.attack*growth,
      defense:unit.stats.defense*growth,attackSpeed:unit.stats.attackSpeed*growth,
    }}))
    expect(teamPower(enemyTeam(chapter,20))).toBe(teamPower(expected))
  }
  expect(enemyGrowth(200,economyConfig)).toBe(1)
  expect(enemyGrowth(201,economyConfig)).toBeCloseTo(1.00065,10)
  expect(enemyGrowth(240,economyConfig)).toBeCloseTo(1.00065**40,10)
  const c=economyConfig.campaign
 expect(enemyGrowth(540,economyConfig)).toBeCloseTo(1.00065**340,10)
 expect(enemyGrowth(541,economyConfig)).toBeCloseTo(1.00065**340*c.endlessMidGrowth!,10)
 expect(enemyGrowth(901,economyConfig)).toBeCloseTo(1.00065**340*c.endlessMidGrowth!**360*c.endlessLateGrowth,10)
  expect(teamPower(enemyTeam(12,20))).toBeGreaterThan(teamPower(enemyTeam(10,20)))
})
it('squad validation rejects unowned, duplicate and wrong row',()=>{
  const s=strong()
  for(const slots of [['lyra',null,null,null,null],['seira','seira',null,null,null],['echo',null,null,null,null],[null,null,'gretta',null,null]] as Squad[])expect(applyCommand(s,{type:'squad-set',slots},0).ok).toBe(false)
  expect(run(s,{type:'squad-set',slots:[null,null,'lyra','mia',null]}).state.squad).toEqual([null,null,'lyra','mia',null])
})
it('first clear pays once, same RNG is rejected, replay has no reward and result is reproducible',()=>{
  const s=strong(),r=fight(s)
  expect(r.state.lastBattle?.winner).toBe('A')
  expect(r.state.campaign).toEqual({chapter:1,stage:2})
  expect(r.reward).toEqual(campaignReward(1,1))
  expect(r.state.balances.crystals).toBe(10)
  expect(r.state.campaignRng).not.toBe(s.campaignRng)
  expect(r.state.rng).toEqual(s.rng)
  expect(replayCampaignBattle(r.state.lastBattle!).winner).toBe('A')
  expect(fight(JSON.parse(JSON.stringify(s)) as SaveState)).toEqual(r)
  expect(applyCommand(r.state,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng},0).ok).toBe(false)
  const repeat=fight(r.state,1,1)
  expect(repeat.reward).toEqual(zeroAmounts())
  expect(repeat.state.balances).toEqual(r.state.balances)
  expect(repeat.state.campaign).toEqual(r.state.campaign)
  expect(s.campaign.stage).toBe(1)
})
it('chapter boss advances chapter and awards one free pull which consumes the ticket not crystals',()=>{
  const s=strong();s.campaign={chapter:1,stage:20}
  const r=fight(s)
  expect(r.state.lastBattle?.winner).toBe('A')
  expect(r.state.campaign).toEqual({chapter:2,stage:1})
  expect(r.state.maxReachedChapter).toBe(2)
  expect(r.state.freeSummons).toBe(1)
  expect(r.reward).toEqual({credits:240,heroXp:160,essence:0,crystals:50})
  expect(campaignReward(2,5).credits).toBeCloseTo(128.4)
  const repeat=fight(r.state,1,20)
  expect(repeat.state.freeSummons).toBe(1)
  const free=run(repeat.state,{type:'summon-free'}).state
  expect(free.freeSummons).toBe(0)
  expect(free.balances.crystals).toBe(50)
  expect(free.lastSummon).toHaveLength(1)
  expect(applyCommand(free,{type:'summon-free'},0).ok).toBe(false)
})
it('AFK bonus starts at zero, caps at +300%, settles old rate before advancement',()=>{
  expect(campaignAfkMultiplier({chapter:1,stage:1})).toBe(1)
  expect(campaignAfkMultiplier({chapter:1,stage:2})).toBeCloseTo(1.03)
  expect(campaignAfkMultiplier({chapter:6,stage:1})).toBe(4)
  expect(campaignAfkMultiplier({chapter:20,stage:1})).toBe(4)
  const s=strong(),r=fight(s,1,1,3600000)
  expect(r.state.afkBank).toBeCloseTo(afkRate(s,economyConfig,'1970-01-01')/24)
  expect(afkRate(r.state,economyConfig)).toBeCloseTo(afkRate(s,economyConfig)*1.03)
})
it('rejects locked stage, insufficient roster and defeat has no rewards',()=>{
  const s=strong()
  expect(applyCommand(s,{type:'battle-resolve',chapter:1,stage:2,seed:s.campaignRng},0).ok).toBe(false)
  const empty=createInitialState(1,0)
  expect(applyCommand(empty,{type:'battle-resolve',chapter:1,stage:1,seed:empty.campaignRng},0).ok).toBe(false)
  s.campaign={chapter:10,stage:20};s.maxReachedChapter=10
  for(const h of Object.values(s.heroes)){h.level=1;h.stars=1}
  const r=fight(s)
  expect(r.state.lastBattle?.winner).not.toBe('A')
  expect(r.reward).toEqual(zeroAmounts());expect(r.state.campaign).toEqual(s.campaign)
})
it('power includes faction multiplier once',()=>{
  const units=enemyTeam(2,5)
  const raw=units.reduce((n,u)=>n+u.stats.hp/10+u.stats.attack*2+u.stats.defense*1.5,0)
  expect(teamPower(units)).toBe(Math.round(raw*(1+teamFaction(units))))
})

it('a real five-hero faction squad has a 20 percent bonus and legal positions',()=>{
  let state=createInitialState(42,0)
  const members=economyConfig.heroes.catalog.filter(h=>h.faction==='aurora')
  for(const member of members){
    const grant=applyCommand(state,{type:'dev-grant-hero',id:member.id},0,economyConfig,undefined,true)
    if(!grant.ok)throw Error(grant.error)
    state=grant.value.state
  }
  state=run(state,{type:'squad-set',slots:['seira','kaeli','lyra','mia','oriel']}).state
  expect(state.squad.every(id=>id!==null)).toBe(true)
  expect(teamFaction(state.squad.map((id,i)=>({id:'A-'+i,heroId:id!,position:i<2?'front':'back',stats:{hp:1,attack:1,defense:1,attackSpeed:1},stars:1,level:1,scale:1})))).toBe(.20)
})

it('normalizes whole enemy squads without changing templates or relative stats',()=>{
  const plain={...economyConfig,campaign:{...economyConfig.campaign,enemyPowerNormalization:0}}
  for(const stage of [1,5,20]){
    const before=enemyTeam(9,stage,plain),after=enemyTeam(9,stage)
    const factor=after[0]!.scale/before[0]!.scale
    expect(factor).toBeGreaterThan(0)
    for(let i=0;i<before.length;i++){
      const a=after[i]!,b=before[i]!
      expect(a.heroId).toBe(b.heroId)
      expect(a.level).toBe(b.level)
      expect(a.scale/b.scale).toBeCloseTo(factor,10)
      for(const key of ['hp','attack','defense','attackSpeed'] as const)expect(a.stats[key]).toBeCloseTo(b.stats[key]*factor,8)
    }
  }
})

it('applies full boss HP attack and defense premiums after normalization, without multiplying attack speed again',()=>{
  const plain={...economyConfig,campaign:{...economyConfig.campaign,stageBossScale:1,chapterBossScale:1}}
  expect(economyConfig.campaign.stageBossScale).toBe(1.15)
  expect(economyConfig.campaign.chapterBossScale).toBe(1.3)
  for(const [chapter,stage,ratio] of [[1,5,1.15],[10,20,1.3],[30,20,1.3]] as const){
    const before=enemyTeam(chapter,stage,plain),after=enemyTeam(chapter,stage)
    expect(after.slice(1)).toEqual(before.slice(1))
    expect(after[0]!.scale).toBeCloseTo(before[0]!.scale*ratio,10)
    for(const key of ['hp','attack','defense'] as const)expect(after[0]!.stats[key]).toBeCloseTo(before[0]!.stats[key]*ratio,8)
    expect(after[0]!.stats.attackSpeed).toBe(before[0]!.stats.attackSpeed)
    expect(after[0]!.bossName).toBe(before[0]!.bossName)
    expect(after[0]!.ultimateHeroId).toBe(before[0]!.ultimateHeroId)
  }
})

it('late curve is continuous, monotone and leaves boss premiums intact',()=>{
  const c=economyConfig.campaign
  expect(c.enemyLevelLateStart).toBe(540)
  expect(c.endlessLateStart).toBe(900)
  const at=(g:number)=>enemyTeam(Math.floor((g-1)/20)+1,(g-1)%20+1)[0]!.level
  for(const g of [539,540,541,899,900,901,1400,1900]){
    expect(at(g+1)).toBeGreaterThanOrEqual(at(g))
    expect(at(g+1)-at(g)).toBeLessThanOrEqual(1)
    expect(enemyGrowth(g+1,economyConfig)).toBeGreaterThan(enemyGrowth(g,economyConfig))
  }
  expect(enemyGrowth(901,economyConfig)/enemyGrowth(900,economyConfig)).toBeCloseTo(c.endlessLateGrowth,10)
})

it('records three rewarded campaign battles once each and starts a new day row',()=>{
 let state=strong()
 state.rewardLog=[]
 for(let n=0;n<3;n++)state=fight(state).state
 expect(state.rewardLog.filter(row=>row.source==='campaign')).toMatchObject([{count:3}])
 const before=state.balances.credits
 const result=applyCommand(state,{type:'battle-resolve',chapter:state.campaign.chapter,stage:state.campaign.stage,seed:state.campaignRng},0,economyConfig,'1970-01-02')
 if(!result.ok)throw Error(result.error)
 expect(result.value.state.rewardLog.filter(row=>row.source==='campaign')).toHaveLength(2)
 expect(result.value.state.rewardLog.find(row=>row.day==='1970-01-02')?.amounts.credits).toBe(result.value.state.balances.credits-before)
})
