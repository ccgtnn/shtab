import { describe, expect, it } from 'vitest'
import { createRngStates, dayFromOrdinal, dayOrdinal, gameDayKeyFallback, next } from './index'
describe('core', () => {
  it('uses UTC+1 day boundary, including month/year/leap transitions', () => {
    expect(gameDayKeyFallback(0)).toBe('1970-01-01')
    expect(gameDayKeyFallback(23 * 3600000 - 1)).toBe('1970-01-01')
    expect(gameDayKeyFallback(23 * 3600000)).toBe('1970-01-02')
    for (const day of ['1969-12-31', '2000-02-29', '2026-12-31', '2027-01-01']) expect(dayFromOrdinal(dayOrdinal(day))).toBe(day)
    expect(dayOrdinal('2025-02-29')).toBeNaN()
  })
  it('replays serialized independent RNG streams', () => {
    const rng = createRngStates(42)
    expect(new Set(Object.values(rng)).size).toBe(4)
    expect(next(0).value).toBe(0.26642920868471265)
    expect(next(rng.bag)).toEqual(next(JSON.parse(JSON.stringify(rng)).bag))
    const moved = { ...rng, bag: next(rng.bag).nextState }
    expect(moved.gacha).toBe(rng.gacha)
    expect(moved.combat).toBe(rng.combat)
    expect(moved.puzzles).toBe(rng.puzzles)
  })
})
