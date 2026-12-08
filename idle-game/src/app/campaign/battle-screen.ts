import type { BattleEvent } from '../../core'

export const ATTACK_SCREEN_MS=200
export const MIN_BATTLE_SCREEN_MS=8_000
export const MAX_BATTLE_SCREEN_MS=30_000

/** Presentation time only: receipts and combat timestamps remain unchanged. */
export function battleScreenMs(events:readonly BattleEvent[]):number {
  const attacks=events.reduce((count,event)=>count+Number(event.type==='attack'),0)
  return Math.min(MAX_BATTLE_SCREEN_MS,Math.max(MIN_BATTLE_SCREEN_MS,attacks*ATTACK_SCREEN_MS))
}
