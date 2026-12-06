import type { GameDay } from './types'
export interface Clock { nowMs(): number }
export const DAY_MS = 86_400_000
// Proleptic Gregorian calendar conversion, without reading clocks or using Date.
// Days are counted from 1970-01-01 (civil_from_days / days_from_civil).
export function dayFromOrdinal(day: number): GameDay {
  const z = day + 719468
  const era = Math.floor(z / 146097), doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1, month = mp + (mp < 10 ? 3 : -9)
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0)
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(d).padStart(2, '0')].join('-')
}
export function dayOrdinal(day: GameDay): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NaN
  const year = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10))
  const y = year - (m <= 2 ? 1 : 0), era = Math.floor(y / 400), yoe = y - era * 400
  const mp = m + (m > 2 ? -3 : 9)
  const result = era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100)
    + Math.floor((153 * mp + 2) / 5) + d - 1 - 719468
  return dayFromOrdinal(result) === day ? result : NaN
}
export function gameDayKeyFallback(ms: number): GameDay {
  return dayFromOrdinal(Math.floor((ms + 3_600_000) / DAY_MS))
}
