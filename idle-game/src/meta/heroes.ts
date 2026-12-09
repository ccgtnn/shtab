import { calculateFactionBonus, dayOrdinal, ok, err, type Result, type HeroGrantKind, type Faction, type HeroDef, type HeroStats, type HeroProgress, type HeroInvestment, type GameDay } from '../core'
import { economyConfig, hourlyRate, type EconomyConfig } from './economy/config'
import { isSummonOnly,beyondStatMultiplier } from './beyond'
import { compartmentEffect } from './ship'
import type { SaveState } from './state'
export type HeroAction = { type:'hero-level-up'|'hero-breakthrough'|'hero-reset'|'dev-grant-hero'; id:string }
export type HeroError = 'INVALID_COMMAND'|'INVALID_DAY'|'INSUFFICIENT_RESOURCES'|'MAX_LEVEL'|'BREAKTHROUGH_REQUIRED'|'RESET_LIMIT'
export const zeroInvestment = ():HeroInvestment => ({heroXp:0,credits:0,essence:0})
const initialHero = (stars:number):HeroProgress => ({level:1,stars,breakthroughs:[],invested:zeroInvestment()})
export function heroDefinition(id:string,config:EconomyConfig=economyConfig):HeroDef|undefined {
  const def=config.heroes.catalog.find(h=>h.id===id)
  if(!def)return
  const p=config.heroes.roles[def.role], m=config.heroes.rarityMultiplier[def.rarity]*(isSummonOnly(id)?beyondStatMultiplier:1)
  const f=config.heroes.statFactors[def.id]
  return {...def,baseStats:{hp:Math.round(p.hp*m*(f?.hp??1)),attack:Math.round(p.attack*m*(f?.attack??1)),defense:Math.round(p.defense*m*(f?.defense??1)),attackSpeed:p.attackSpeed*m*(f?.attackSpeed??1)}}
}
export function heroStats(def:HeroDef,hero:HeroProgress,config:EconomyConfig=economyConfig):HeroStats {
  const star=1+hero.stars*config.heroes.starBonus
  const level=1+(hero.level-1)*config.heroes.levelBonus
  const m=star*level, base=def.baseStats
  return {hp:Math.round(base.hp*m),attack:Math.round(base.attack*m),defense:Math.round(base.defense*m),attackSpeed:Math.round(base.attackSpeed*m*1000)/1000}
}
// Team-wide fractional bonus, based on the largest faction group. Empty slots
// are ignored; the higher threshold replaces (does not stack with) the lower.
export function factionBonus(factions: readonly (Faction|null)[],config:EconomyConfig=economyConfig):number {
  return calculateFactionBonus(factions,config.heroes.factionBonus)
}
export function heroLevelCap(hero:HeroProgress,config:EconomyConfig=economyConfig) {
  const c=config.heroes
  return hero.stars===c.finalStars&&hero.breakthroughs.includes(c.finalBreakthroughLevel)
    ?c.maxLevel:Math.min(c.maxLevel,c.capBase+c.capPerStar*hero.stars)
}
export function needsHeroBreakthrough(hero:HeroProgress,config:EconomyConfig=economyConfig) {
  const c=config.heroes
  if(hero.level>=c.maxLevel||hero.breakthroughs.includes(hero.level))return false
  return (hero.level%c.breakthroughEvery===0&&hero.level<heroLevelCap(hero,config))
    || (hero.stars===c.finalStars&&hero.level===c.finalBreakthroughLevel)
}
function costScale(level:number,config:EconomyConfig) {return config.heroes.costGrowth**(level-1)}
export function heroLevelCost(state:SaveState,hero:HeroProgress,config:EconomyConfig=economyConfig):HeroInvestment {
  const scale=config.heroes.levelHours*costScale(hero.level,config)*(1-compartmentEffect('cabins',state.compartments.cabins,config))
  return {heroXp:Math.ceil(hourlyRate('heroXp',state.maxReachedChapter,config)*scale*config.heroes.levelXpFactor),credits:Math.ceil(hourlyRate('credits',state.maxReachedChapter,config)*scale*config.heroes.levelCreditsFactor),essence:0}
}
export function heroBreakthroughCost(state:SaveState,hero:HeroProgress,config:EconomyConfig=economyConfig):HeroInvestment {
  return {heroXp:0,credits:0,essence:Math.ceil(hourlyRate('essence',state.maxReachedChapter,config)*config.heroes.breakthroughHours*costScale(hero.level,config))}
}
const spend = (state:SaveState,hero:HeroProgress,cost:HeroInvestment) => {
  const keys=['heroXp','credits','essence'] as const
  if(keys.some(k=>!Number.isSafeInteger(cost[k])||cost[k]<0||state.balances[k]<cost[k]||!Number.isSafeInteger(hero.invested[k]+cost[k])))return false
  for(const k of keys){state.balances[k]-=cost[k];hero.invested[k]+=cost[k]}
  return true
}
// Only called on the private command draft by hero and summon commands.
export function grant(state:SaveState,def:HeroDef,config:EconomyConfig,source?:'summon'):Result<HeroGrantKind,HeroError> {
  if(isSummonOnly(def.id)&&source!=='summon')return err('INVALID_COMMAND')
  const h=Object.hasOwn(state.heroes,def.id)?state.heroes[def.id]:undefined
  if(!h){state.heroes[def.id]=initialHero(config.heroes.initialStars);return ok('new')}
  if(h.stars<config.heroes.rarityCap[def.rarity]){h.stars++;return ok('star')}
  if(!Number.isSafeInteger(state.shards+config.heroes.shardsPerDuplicate))return err('INVALID_COMMAND')
  state.shards+=config.heroes.shardsPerDuplicate
  return ok('shard')
}
export function applyHeroAction(draft:SaveState,cmd:HeroAction,today:GameDay,config:EconomyConfig,allowDevGrant=false):HeroError|undefined {
  const def=heroDefinition(cmd.id,config)
  if(!def)return 'INVALID_COMMAND'
  if(cmd.type==='dev-grant-hero'){
    if(!allowDevGrant)return 'INVALID_COMMAND'
    const granted=grant(draft,def,config)
    return granted.ok?undefined:granted.error
  }
  const hero=Object.hasOwn(draft.heroes,cmd.id)?draft.heroes[cmd.id]:undefined
  if(!hero)return 'INVALID_COMMAND'
  if(cmd.type==='hero-level-up'){
    if(hero.level>=heroLevelCap(hero,config))return needsHeroBreakthrough(hero,config)?'BREAKTHROUGH_REQUIRED':'MAX_LEVEL'
    if(needsHeroBreakthrough(hero,config))return 'BREAKTHROUGH_REQUIRED'
    if(!spend(draft,hero,heroLevelCost(draft,hero,config)))return 'INSUFFICIENT_RESOURCES'
    hero.level++
  }else if(cmd.type==='hero-breakthrough'){
    if(!needsHeroBreakthrough(hero,config))return 'INVALID_COMMAND'
    if(!spend(draft,hero,heroBreakthroughCost(draft,hero,config)))return 'INSUFFICIENT_RESOURCES'
    hero.breakthroughs.push(hero.level)
  }else{
    if(!Number.isFinite(dayOrdinal(today)))return 'INVALID_DAY'
    if(draft.lastHeroResetDay!==null&&dayOrdinal(today)<=dayOrdinal(draft.lastHeroResetDay))return 'RESET_LIMIT'
    if(hero.level===1&&!hero.breakthroughs.length)return 'INVALID_COMMAND'
    const keys=['heroXp','credits','essence'] as const
    if(keys.some(k=>!Number.isSafeInteger(draft.balances[k]+hero.invested[k])))return 'INVALID_COMMAND'
    for(const k of keys)draft.balances[k]+=hero.invested[k]
    draft.heroes[cmd.id]=initialHero(hero.stars)
    draft.lastHeroResetDay=today
  }
}
