import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import type { TrackerCell, TrackerGroup, TrackerStats } from '@/api'
import type { Tone } from '@/shared'
export const groupTones: Record<TrackerGroup, Tone> = { pills: 'green', habits: 'yellow', body: 'blue', symptoms: 'red', other: 'purple' }
export const dateShift = (date: string, days: number) => format(addDays(parseISO(date), days), 'yyyy-MM-dd')
export function gridRange(today: string) {
  const monday = startOfWeek(parseISO(today), { weekStartsOn: 1 })
  return { from: format(addDays(monday, -77), 'yyyy-MM-dd'), to: format(addDays(monday, 6), 'yyyy-MM-dd') }
}
export function streakText(tracker: TrackerStats) {
  if (tracker.impact === 0 || tracker.currentStreak == null) return ''
  return tracker.impact > 0 ? `🔥 ${tracker.currentStreak} дней подряд` : `${tracker.currentStreak} дней без`
}
export function cellColor(cell: TrackerCell, group: TrackerGroup, values: number[]) {
  if (cell.state === 'future') return 'transparent'
  if (cell.state === 'not_due') return 'var(--tracker-not-due)'
  if (cell.state === 'unmarked') return 'transparent'
  if (cell.state === 'missed') return 'var(--tracker-missed)'
  if (cell.number == null || !values.length) return `var(--${groupTones[group]})`
  // Visual intensity only: no streak, score or aggregate is computed here.
  const min = Math.min(...values), max = Math.max(...values)
  const percent = min === max ? 100 : 25 + 75 * Math.max(0, Math.min(1, (cell.number - min) / (max - min)))
  return `color-mix(in srgb, var(--${groupTones[group]}) ${percent}%, var(--card))`
}
export const percentLabel = (ratio: number | null) => ratio == null ? '—' : `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(ratio * 100)}%`
