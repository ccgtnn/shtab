import type { GameDay } from '../core'
import type { SaveState, Claim } from './state'
import { allReward } from './economy/rewards'
import type { Amounts, EconomyConfig } from './economy/config'
export interface TrainingRound { game: string; difficulty: number; q: number; passedAntiAfk: boolean; durationMs: number }
export interface GameSession { id: string; day: GameDay; game: string; difficulty: number; q: number; duration_ms: number }
export function validRounds(rounds: TrainingRound[]): boolean {
  return rounds.length === 4 && new Set(rounds.map(r => r.game)).size === 4
    && rounds.every(r => /^[a-z0-9-]{1,80}$/.test(r.game) && Number.isInteger(r.difficulty) && r.difficulty >= 1 && r.difficulty <= 100
      && Number.isFinite(r.q) && r.q >= 0 && r.q <= 1 && typeof r.passedAntiAfk === 'boolean'
      && Number.isInteger(r.durationMs) && r.durationMs > 0 && r.durationMs <= 2147483647)
    && rounds.some(r => r.passedAntiAfk)
}
export function sessionId(state: SaveState) {
  const seed = state.sessionSeed.toString(16).padStart(8, '0')
  const counter = (++state.sessionCounter).toString(16).padStart(12, '0')
  return seed + '-0000-4000-8000-' + counter
}
export function trainingReward(state: SaveState, day: GameDay, rounds: TrainingRound[], config: EconomyConfig):
  { reward: Amounts; claims: Claim[]; sessions: GameSession[] } {
  const count = state.trainingCounts[day] ?? 0
  const key = 'daily-training:' + day
  const first = count === 0 && state.localClaims[key] === undefined
  const scale = first ? 1 : count <= 1 ? config.training.repeat : config.training.further
  const weight = config.training.completionWeight
  const quality = rounds.reduce((sum, r) => sum + (r.passedAntiAfk ? weight + (1 - weight) * r.q : 0), 0) / rounds.length
  const reward = allReward(state, config.training.hours * scale * quality, config)
  reward.crystals = config.training.crystals * scale * quality
  state.trainingCounts[day] = Math.max(count, first ? 0 : 1) + 1
  const claims: Claim[] = first ? [{ key, day }] : []
  if (first) state.localClaims[key] = 1
  const sessions = rounds.map(r => ({ id: sessionId(state), day, game: r.game, difficulty: r.difficulty, q: r.q, duration_ms: r.durationMs }))
  return { reward, claims, sessions }
}
