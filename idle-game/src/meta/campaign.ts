import { normalizeBattleSpeed } from './battle-tempo'
import { activeSeason } from './events'
import { grantItems } from './items'
import { next, type Squad,type BattleUnitInput,type CampaignUnit,type CampaignBattleReceipt,type SkillRulesVersion,type GameDay } from '../core'
import { simulateBattle } from '../engines'
import { economyConfig, hourlyRate, zeroAmounts,type EconomyConfig,type Amounts } from './economy/config'
import { equipmentSpeedBonus } from './equipment'
import { effectiveHeroLevel,initialResonanceLevel } from './resonance'
import { heroDefinition, factionBonus } from './heroes'
import { battleUnit,positionFor } from './battle'
import { chapterLocation } from './campaign-locations'
import { neurosyncBonus } from './neurosync'
import { baseAfkRate,settleAfk,compartmentEffect,shipBattleBonuses } from './ship'
import { globalStage } from './campaign-progress'
export { globalStage,completedStages,campaignAfkMultiplier } from './campaign-progress'
import type { SaveState } from './state'
export { chapterLocation,locations,bossArtId } from './campaign-locations'
export type CampaignAction={type:'squad-set';slots:Squad}|{type:'battle-start'|'battle-resolve';chapter:number;stage:number;seed:number}
export const enemyCount=(chapter:number,stage:number)=>chapter===1?Math.min(5,stage):5
export const validStage=(chapter:number,stage:number)=>Number.isSafeInteger(chapter)&&chapter>=1&&Number.isSafeInteger(stage)&&stage>=1&&stage<=20&&Number.isSafeInteger(globalStage(chapter,stage))
export function validSquad(state:Pick<SaveState,'heroes'>,slots:readonly (string|null)[],config:EconomyConfig=economyConfig):slots is Squad{
  if(slots.length!==5)return false
  const seen=new Set<string>()
  for(const [i,id] of slots.entries()){
    if(id===null)continue
    const def=heroDefinition(id,config)
    if(!def||!Object.hasOwn(state.heroes,id)||seen.has(id)||positionFor(def)!==(i<2?'front':'back'))return false
    seen.add(id)
  }
  return true
}
const snapshot=(u:BattleUnitInput,level:number,scale=1):CampaignUnit=>({id:u.id,heroId:u.heroId!,position:u.position,stats:{hp:u.stats.hp*scale,attack:u.stats.attack*scale,defense:u.stats.defense*scale,attackSpeed:u.stats.attackSpeed*scale},stars:u.stars,level,scale})
export function playerTeam(state:SaveState,config:EconomyConfig=economyConfig,day?:GameDay):CampaignUnit[]{
  const team:CampaignUnit[]=state.squad.flatMap((id,i)=>{
    const h=id&&Object.hasOwn(state.heroes,id)?state.heroes[id]:undefined
    if(!id||!h||!heroDefinition(id,config)?.skills)return []
    const level=effectiveHeroLevel(state,id),speed=equipmentSpeedBonus(state,id,config)
    return [{...snapshot(battleUnit(id,level,h.stars,'A-'+i,config,state),level),...(speed?{equipmentSpeedBonus:speed}:{})}]
  })
  const season=activeSeason(day,config)
  for(const unit of team)if(heroDefinition(unit.heroId,config)?.faction===season.faction){
    for(const key of ['hp','attack','defense','attackSpeed'] as const)unit.stats[key]*=season.statMultiplier
  }
  for(const unit of team)if(unit.heroId==='zovushchaya'||unit.heroId==='bezymyannaya'){
    const owned=config.heroes.catalog.filter(hero=>hero.rarity==='SSR'&&state.heroes[hero.id]&&!team.some(ally=>ally.heroId===hero.id))
    const pool=owned.length?owned:config.heroes.catalog.filter(hero=>hero.rarity==='SSR'&&hero.id!==unit.heroId&&!team.some(ally=>ally.heroId===hero.id))
    unit.reinforcements=pool.map((hero,index)=>{
      const progress=owned.length?state.heroes[hero.id]:undefined
      const level=progress?effectiveHeroLevel(state,hero.id):unit.level,stars=progress?.stars??unit.stars
      return snapshot(battleUnit(hero.id,level,stars,'A-'+index,config,progress?state:undefined),level)
    })
  }
  return team
}
export function enemyGrowth(g:number,config:EconomyConfig){
  const c=config.campaign,first=Math.max(0,Math.min(g,c.endlessLateStart)-200),late=Math.max(0,g-c.endlessLateStart)
  if(c.endlessMidGrowth===undefined||c.endlessMidGrowth===c.endlessGrowth)return c.endlessGrowth**first*c.endlessLateGrowth**late
  const base=Math.min(first,Math.max(0,c.enemyLevelLateStart-200))
  return c.endlessGrowth**base*c.endlessMidGrowth**(first-base)*c.endlessLateGrowth**late
}
// Piecewise level curve continuous at the late-stage pivot; no calendar gates.
export function enemyLevel(g:number,config:EconomyConfig){
 const c=config.campaign,p=Math.min(g,c.enemyLevelLateStart),d=Math.max(0,g-p)
 const early=p*c.enemyLevelLinear+c.enemyLevelLog*Math.log1p(p/c.enemyLevelLogScale)
 const late=d*c.enemyLevelLateLinear+c.enemyLevelLateLog*Math.log((g+c.enemyLevelLogScale)/(p+c.enemyLevelLogScale))
 return 1+Math.floor((early+late)*(1-c.enemyLevelEarlyRelief*Math.max(0,1-g/c.enemyLevelReliefStages)))
}
export function campaignReleaseGrowth(g:number,config:EconomyConfig=economyConfig){
  const c=config.campaign
  return 1+c.releaseGrowthBonus*Math.max(0,Math.min(1,(g-c.releaseGrowthStart)/c.releaseGrowthSpan))
}
export function enemyTeam(chapter:number,stage:number,config:EconomyConfig=economyConfig):CampaignUnit[]{
  if(!validStage(chapter,stage))throw Error('Invalid campaign stage')
  const g=globalStage(chapter,stage),level=enemyLevel(g,config),count=enemyCount(chapter,stage)
  // Continue scaling beyond the player cap; use finite numbers only.
  const growth=enemyGrowth(g,config)*campaignReleaseGrowth(g,config)
  const enemyConfig={...config,heroes:{...config.heroes,statFactors:config.heroes.enemyStatFactors}}
  if(!Number.isFinite(growth))throw Error('Campaign stat overflow')
  let rng=g>>>0
  const pick=(pool:string[])=>{const d=next(rng);rng=d.nextState;return pool.splice(Math.floor(d.value*pool.length),1)[0]!}
  const catalog=config.heroes.catalog.filter(h=>!config.campaign.enemyCatalogIds||config.campaign.enemyCatalogIds.includes(h.id))
  const front=catalog.filter(h=>positionFor(h)==='front').map(h=>h.id)
  const back=catalog.filter(h=>positionFor(h)==='back').map(h=>h.id)
  const layout=count===1?['front']:count===2?['front','back']:count===3?['front','back','back']:count===4?['front','front','back','back']:['front','front','back','back','back']
  const units=layout.map((row,i)=>{
    const id=pick(row==='front'?front:back)
    const boss=i===0&&stage%5===0,scale=growth
    const u=snapshot(battleUnit(id,level,1,'B-'+i,enemyConfig),level,scale)
    if(boss&&stage===20){
      const loc=chapterLocation(chapter)
      u.bossId=loc.bossId;u.bossName=loc.bossName
      u.ultimateHeroId=catalog[(chapter-1)%catalog.length]!.id
    }else if(boss){u.bossName='Элитный противник'}
    return u
  })
  const normalize=config.campaign.enemyPowerNormalization
  if(normalize>0&&count===5){
    const baseline=catalog.map(h=>snapshot(battleUnit(h.id,level,1,h.id,enemyConfig),level))
    const raw=(u:CampaignUnit)=>u.stats.hp/10+u.stats.attack*2+u.stats.defense*1.5
    const average=(row:'front'|'back')=>{
      const pool=baseline.filter(u=>u.position===row)
      return pool.reduce((n,u)=>n+raw(u),0)/pool.length
    }
    const expected=(2*average('front')+3*average('back'))*1.04
    const actual=units.reduce((n,u)=>n+raw(u)/u.scale,0)*(1+teamFaction(units,config))
    const factor=(expected/actual)**normalize
    for(const u of units){
      u.scale*=factor
      u.stats.hp*=factor;u.stats.attack*=factor;u.stats.defense*=factor;u.stats.attackSpeed*=factor
    }
  }
  // Apply boss premium after composition normalization, never normalize it away.
  const boss=units[0]
  if(boss&&stage%5===0){
    const factor=stage===20?config.campaign.chapterBossScale:config.campaign.stageBossScale
    boss.scale*=factor
    boss.stats.hp*=factor;boss.stats.attack*=factor;boss.stats.defense*=factor;boss.stats.attackSpeed*=factor**config.campaign.bossSpeedExponent
  }
  return units
}
export function teamFaction(units:readonly CampaignUnit[],config:EconomyConfig=economyConfig){
  return factionBonus(units.map(u=>heroDefinition(u.heroId,config)?.faction??null),config)
}
type PowerStats=Pick<CampaignUnit,'stats'|'equipmentSpeedBonus'>
function unitPower(unit:PowerStats,attackMultiplier=1,total=0){
  return total+unit.stats.hp/10+unit.stats.attack*attackMultiplier*2*(1+(unit.equipmentSpeedBonus??0))+unit.stats.defense*1.5
}
export function heroPower(unit:PowerStats){
  return Math.round(unitPower(unit))
}
export function teamPower(units:readonly CampaignUnit[],config:EconomyConfig=economyConfig,neuroSync=1,attackMultiplier=1){
  return Math.round(units.reduce((total,unit)=>unitPower(unit,attackMultiplier,total),0)*(1+teamFaction(units,config))*neuroSync)
}
function engineTeam(units:readonly CampaignUnit[],config:EconomyConfig,skillRules:SkillRulesVersion):{units:BattleUnitInput[]}{
  return {units:units.map(u=>{
    const hero=heroDefinition(u.heroId,config)
    const ult=u.ultimateHeroId?heroDefinition(u.ultimateHeroId,config)?.skills?.ult:undefined
    if(!hero?.skills)throw Error('Unknown combat template')
    return {id:u.id,heroId:u.heroId,position:u.position,faction:hero.faction,rarity:skillRules==='rarity'?hero.rarity:undefined,stats:{...u.stats},stars:u.stars,...(u.bossName?{boss:true}:{}),...(u.reinforcements?{reinforcements:engineTeam(u.reinforcements,config,skillRules).units}:{}),skills:ult?{passive:hero.skills.passive,ult}:hero.skills}
  })}
}
export function replayCampaignBattle(receipt:Pick<CampaignBattleReceipt,'seed'|'teamA'|'teamB'|'neuroSync'|'attackMultiplier'|'startingEnergy'|'skillRules'|'energyInjections'|'boardEffects'>,config:EconomyConfig=economyConfig){
  return simulateBattle({...engineTeam(receipt.teamA,config,receipt.skillRules),neuroSync:receipt.neuroSync,attackMultiplier:receipt.attackMultiplier,startingEnergy:receipt.startingEnergy},{...engineTeam(receipt.teamB,config,receipt.skillRules),neuroSync:1},receipt.seed,{...config.battle,faction:config.heroes.factionBonus},receipt.energyInjections,receipt.boardEffects)
}
export function campaignReward(chapter:number,stage:number,config:EconomyConfig=economyConfig,bridgeLevel=config.ship.minLevel):Amounts{
  const c=config.campaign,kind=stage===20?'chapterBoss':stage%5===0?'stageBoss':'normal'
  return {...zeroAmounts(),credits:hourlyRate('credits',chapter,config)*c.hours[kind],heroXp:hourlyRate('heroXp',chapter,config)*c.hours[kind],crystals:Math.round(c.crystals[kind]*(1+compartmentEffect('bridge',bridgeLevel,config)))}
}
// Both command names are atomic: no separately persisted battle-start, and no
// client-supplied result/reward. The expected stream word rejects stale replays.
export function applyCampaignAction(draft:SaveState,cmd:CampaignAction,nowMs:number,config:EconomyConfig,day:GameDay):Amounts|null{
  if(cmd.type==='squad-set'){
    if(!validSquad(draft,cmd.slots,config))return null
    draft.squad=[...cmd.slots];return zeroAmounts()
  }
  if(!validStage(cmd.chapter,cmd.stage)||cmd.seed!==draft.campaignRng||!validSquad(draft,draft.squad,config))return null
  const g=globalStage(cmd.chapter,cmd.stage),current=globalStage(draft.campaign.chapter,draft.campaign.stage)
  if(g>current)return null
  if(!Number.isFinite(enemyGrowth(g,config)))return null
  const {teamA,teamB}=normalizeBattleSpeed(playerTeam(draft,config,day),enemyTeam(cmd.chapter,cmd.stage,config),config)
  if(teamA.length<enemyCount(cmd.chapter,cmd.stage))return null
  const draw=next(draft.campaignRng),seed=Math.floor(draw.value*4294967296)
  const neuroSync=1+neurosyncBonus(draft,day,config)
  const bonuses=shipBattleBonuses(draft,config)
  const skillRules='rarity' as const
  const result=replayCampaignBattle({seed,teamA,teamB,neuroSync,...bonuses,skillRules},config)
  const firstClear=g===current&&result.winner==='A'
  const reward=firstClear?campaignReward(cmd.chapter,cmd.stage,config,draft.compartments.bridge):zeroAmounts()
  if(Object.values(reward).some(n=>!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER))return null
  const freeSummons=firstClear&&cmd.stage===20?1:0
  if(firstClear){
    // Accrued AFK is settled under the old rate before advancing.
    settleAfk(draft,nowMs,config,day)
    const oldRate=baseAfkRate(draft,config)
    const oldChapter=draft.maxReachedChapter
    draft.campaign=cmd.stage===20?{chapter:cmd.chapter+1,stage:1}:{chapter:cmd.chapter,stage:cmd.stage+1}
    draft.maxReachedChapter=draft.campaign.chapter
    draft.resonanceLevel??=initialResonanceLevel(draft,config)
    // Bank is stored in equivalent reward-hours; preserve earned currency when B(C) rises.
    draft.afkBank*=hourlyRate('credits',oldChapter,config)/hourlyRate('credits',draft.maxReachedChapter,config)
    draft.afkStoredHours*=oldRate/baseAfkRate(draft,config)*hourlyRate('credits',oldChapter,config)/hourlyRate('credits',draft.maxReachedChapter,config)
    draft.freeSummons+=freeSummons
    if(cmd.stage===20&&!grantItems(draft,[{itemId:'capsule-8',count:1}],config))return null
  }
  draft.campaignRng=draw.nextState
  draft.lastBattle={chapter:cmd.chapter,stage:cmd.stage,seed,teamA,teamB,neuroSync,...bonuses,skillRules,winner:result.winner,durationMs:result.durationMs,firstClear,reward:{...reward},freeSummons}
  return reward
}
