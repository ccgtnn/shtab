import { dayOrdinal, type GameDay } from '../core'
import type { SaveState, StreakKind } from './state'

// Store distinct days, so late yesterday claims do not erase today's streak.
// At most the preceding 64 days are needed for either capped bonus.
export function streakMultiplier(state: SaveState, kind: StreakKind, day: GameDay, rate: number, cap: number, gap: number): number {
  const days = state.streaks[kind]
  if (!days.includes(day)) days.push(day)
  days.sort()
  const end = dayOrdinal(day)
  let count = 0, previous = end
  for (let i = days.length - 1; i >= 0; i--) {
    const current = dayOrdinal(days[i]!)
    if (current > end) continue
    if (previous - current > gap + 1) break
    count++; previous = current
  }
  const latest = dayOrdinal(days[days.length - 1]!)
  state.streaks[kind] = days.filter(d => dayOrdinal(d) >= latest - 64)
  return 1 + Math.min(cap, count * rate)
}
