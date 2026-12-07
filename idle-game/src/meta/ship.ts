import { DAY_MS,dayOrdinal,dayFromOrdinal,type GameDay } from '../core'
import { activeSeason,seasonGameDay } from './seasons'
import type { CompartmentId, SaveState } from './state'
import { economyConfig,type EconomyConfig } from './economy/config'
import { campaignAfkMultiplier } from './campaign-progress'
const HOUR_MS = 3_600_000
const interpolate = (level: number, min: number, max: number, config: EconomyConfig) =>
  min + (max - min) * (level - config.ship.minLevel) / (config.ship.maxLevel - config.ship.minLevel)
/** Base compartment effect; percentages are fractions, energy and hours absolute. */
export function compartmentEffect(id:CompartmentId,level:number,config:EconomyConfig=economyConfig):number {
  const c=config.ship
  switch(id){
    case 'bridge':return interpolate(level,0,c.bridgeCrystalMax,config)
    case 'synchronizer':return interpolate(level,config.neurosync.minBonus,config.neurosync.maxBonus,config)
    case 'armory':return interpolate(level,0,c.armoryAttackMax,config)
    case 'cabins':return interpolate(level,0,c.cabinsDiscountMax,config)
    case 'reactor':return interpolate(level,0,c.reactorEnergyMax,config)
    case 'storage':return interpolate(level,c.storageMin,c.storageMax,config)
    case 'engines':return interpolate(level,c.afkMin,c.afkMax,config)
  }
}
export function shipBattleBonuses(state:Pick<SaveState,'compartments'>,config:EconomyConfig=economyConfig){
  return {attackMultiplier:1+compartmentEffect('armory',state.compartments.armory,config),startingEnergy:compartmentEffect('reactor',state.compartments.reactor,config)}
}
export function baseAfkRate(state: SaveState, config: EconomyConfig) {
  return interpolate(state.compartments.engines, config.ship.afkMin, config.ship.afkMax, config)*campaignAfkMultiplier(state.campaign,config)
}
export function afkRate(state:SaveState,config:EconomyConfig,day?:GameDay) {
 return baseAfkRate(state,config)*activeSeason(day,config).afkMultiplier
}
export function storedAfkHours(state:SaveState,config:EconomyConfig) {
 return state.afkStoredHours||state.afkBank/(baseAfkRate(state,config)/24)
}
export function storageHours(state: SaveState, config: EconomyConfig) {
  return interpolate(state.compartments.storage, config.ship.storageMin, config.ship.storageMax, config)
}
export function upgradeCost(state: SaveState, id: CompartmentId, config: EconomyConfig) {
  const u = state.compartments[id], c = config.ship
  if (u >= c.maxLevel) return null
  return { credits: Math.ceil(c.creditBase * c.creditGrowth ** (u - 1)), essence: (u + 1) % c.essenceEvery === 0 ? c.essencePerLevel * u : 0 }
}
export function observeClock(state: SaveState, nowMs: number, config: EconomyConfig) {
  if (nowMs < state.lastSeenNowMs - config.rollbackToleranceMs) {
    state.clockRollback = true
    state.afkLastSettledAtMs = Math.max(state.afkLastSettledAtMs, state.lastSeenNowMs)
  }
  state.lastSeenNowMs = Math.max(state.lastSeenNowMs, nowMs)
}
export function settleAfk(state:SaveState,nowMs:number,config:EconomyConfig,day?:GameDay) {
  const rate=baseAfkRate(state,config)/24
  const stored=storedAfkHours(state,config)
  const elapsed=Math.max(0,nowMs-state.afkLastSettledAtMs)/HOUR_MS
  const hours=Math.min(elapsed,Math.max(0,storageHours(state,config)-stored))
  const shift=(config.training.utcOffsetHours-4)*HOUR_MS
  const anchor=dayOrdinal(day??seasonGameDay(nowMs,config))-Math.floor((nowMs+shift)/DAY_MS)
  let cursor=state.afkLastSettledAtMs
  const end=cursor+hours*HOUR_MS
  while(cursor<end){
    const ordinal=Math.floor((cursor+shift)/DAY_MS)
    const next=Math.min(end,(ordinal+1)*DAY_MS-shift)
    const season=activeSeason(day?dayFromOrdinal(ordinal+anchor):undefined,config)
    const creditedHours=(next-cursor)/HOUR_MS
    state.afkBank+=creditedHours*rate*season.afkMultiplier
    // Store drop progress in ordinary reward-hours to preserve fractions across weeks.
    state.equipment.afkHours+=creditedHours*season.afkDropMultiplier
    cursor=next
  }
  state.afkStoredHours=stored+hours
  state.afkLastSettledAtMs=Math.max(state.afkLastSettledAtMs,nowMs)
}
export function afkStatus(state:SaveState,config:EconomyConfig) {
 const remainingMs=Math.ceil(Math.max(0,storageHours(state,config)-storedAfkHours(state,config))*HOUR_MS)
 return {afk_settled_at_ms:state.afkLastSettledAtMs,
  afk_full_at_ms:Math.min(Number.MAX_SAFE_INTEGER,state.afkLastSettledAtMs+remainingMs)}
}
