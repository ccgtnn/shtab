import { next } from '../../core'
import type { SaveState } from '../state'
import { currencies, currenciesA, hourlyRate, zeroAmounts, type Amounts, type CurrencyA, type EconomyConfig } from './config'

export function drawSlot(state: SaveState, config: EconomyConfig): CurrencyA {
  if (!state.bag.length) {
    for (const key of currenciesA) for (let n = 0; n < config.bagSlots[key]; n++) state.bag.push(key)
    for (let i = state.bag.length - 1; i > 0; i--) {
      const draw = next(state.rng.bag)
      state.rng.bag = draw.nextState
      const j = Math.floor(draw.value * (i + 1))
      const a = state.bag[i]!, b = state.bag[j]!
      state.bag[i] = b; state.bag[j] = a
    }
  }
  return state.bag.shift()!
}
export function addHours(reward: Amounts, state: SaveState, currency: CurrencyA, hours: number, config: EconomyConfig) {
  reward[currency] += hours * hourlyRate(currency, state.maxReachedChapter, config)
}
export function bagReward(state: SaveState, hours: number, slots: number, config: EconomyConfig): Amounts {
  const reward = zeroAmounts()
  for (let i = 0; i < slots; i++) addHours(reward, state, drawSlot(state, config), hours * config.bagValueScale / slots, config)
  return reward
}
export function allReward(state: SaveState, hours: number, config: EconomyConfig): Amounts {
  const reward = zeroAmounts()
  for (const currency of currenciesA) addHours(reward, state, currency, hours, config)
  return reward
}
export function mergeReward(to: Amounts, from: Amounts) {
  for (const currency of currencies) to[currency] += from[currency]
}
// These helpers mutate only a private command draft. Public commands never mutate input.
export function creditReward(state: SaveState, reward: Amounts) {
  for (const currency of currencies) {
    const amount = state.pendingFractions[currency] + reward[currency]
    // Compensate only binary noise at the integer boundary, never round ordinary fractions up.
    const nearest = Math.round(amount)
    const stable = Math.abs(amount - nearest) <= Number.EPSILON * Math.max(1, amount) * 4 ? nearest : amount
    const whole = Math.floor(stable)
    state.balances[currency] += whole
    state.pendingFractions[currency] = stable - whole
  }
}
