import type { CompartmentId, SaveState } from './state'
import type { EconomyConfig } from './economy/config'
import { campaignAfkMultiplier } from './campaign-progress'
const HOUR_MS = 3_600_000
const interpolate = (level: number, min: number, max: number, config: EconomyConfig) =>
  min + (max - min) * (level - config.ship.minLevel) / (config.ship.maxLevel - config.ship.minLevel)
export function afkRate(state: SaveState, config: EconomyConfig) {
  return interpolate(state.compartments.engines, config.ship.afkMin, config.ship.afkMax, config)*campaignAfkMultiplier(state.campaign,config)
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
export function settleAfk(state: SaveState, nowMs: number, config: EconomyConfig) {
  const rate = afkRate(state, config) / 24
  const elapsed = Math.max(0, nowMs - state.afkLastSettledAtMs) / HOUR_MS
  const cap = storageHours(state, config) * rate
  // Keep old bank at its settled value; upgraded capacity cannot reprice old rewards.
  state.afkBank += Math.min(elapsed * rate, Math.max(0, cap - state.afkBank))
  state.afkLastSettledAtMs = Math.max(state.afkLastSettledAtMs, nowMs)
}

export function afkStatus(state:SaveState,config:EconomyConfig) {
  const rate=afkRate(state,config)/24
  const cap=storageHours(state,config)*rate
  const remainingMs=Math.ceil(Math.max(0,cap-state.afkBank)/rate*HOUR_MS)
  return {afk_settled_at_ms:state.afkLastSettledAtMs,
    afk_full_at_ms:Math.min(Number.MAX_SAFE_INTEGER,state.afkLastSettledAtMs+remainingMs)}
}
