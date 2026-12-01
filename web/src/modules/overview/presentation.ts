import { addDays, addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { ru } from 'date-fns/locale'
import type { OverviewMetric } from '@/api'

export const metrics: { key: OverviewMetric; label: string }[] = [
  { key: 'efficiency', label: 'Эффективность' }, { key: 'mood', label: 'Настроение' },
  { key: 'energy', label: 'Энергия' }, { key: 'wellbeing', label: 'Самочувствие' }, { key: 'sleepScore', label: 'Сон' },
]
const iso = (date: Date) => format(date, 'yyyy-MM-dd')
export const monthRange = (month: string) => ({ from: iso(startOfMonth(parseISO(month))), to: iso(endOfMonth(parseISO(month))) })
export const shiftMonth = (month: string, amount: number) => iso(startOfMonth(addMonths(parseISO(month), amount)))
export function monthTitle(month: string) {
  const title = format(parseISO(month), 'LLLL yyyy', { locale: ru })
  return title.charAt(0).toUpperCase() + title.slice(1)
}
export const dateTitle = (date: string) => format(parseISO(date), 'd MMMM yyyy', { locale: ru })
export function calendarCells(month: string): (string | null)[] {
  const first = startOfMonth(parseISO(month)), offset = (first.getDay() + 6) % 7
  const dates = Array.from({ length: endOfMonth(first).getDate() }, (_, n) => iso(addDays(first, n)))
  // Six fixed rows keep the calendar steady when switching months or loading.
  return [...Array<null>(offset).fill(null), ...dates, ...Array<null>(42 - offset - dates.length).fill(null)]
}
// Colour interpolation is presentation only; all scores come from SQL.
export function dayColor(value: number | null, metric: OverviewMetric): string {
  if (value == null || !Number.isFinite(value)) return 'var(--overview-empty)'
  const min = metric === 'sleepScore' ? 0 : 1
  const position = Math.max(0, Math.min(1, (value - min) / (10 - min)))
  const left = position <= 0.5 ? '--overview-low' : '--overview-middle'
  const right = position <= 0.5 ? '--overview-middle' : '--overview-high'
  const percent = (position <= 0.5 ? position * 2 : (position - 0.5) * 2) * 100
  return `color-mix(in srgb, var(${left}) ${100 - percent}%, var(${right}) ${percent}%)`
}
export function clock(minute: number) {
  const value = ((Math.round(minute) % 1440) + 1440) % 1440
  return `${Math.floor(value / 60).toString().padStart(2, '0')}:${(value % 60).toString().padStart(2, '0')}`
}
export function duration(minutes: number | null) {
  if (minutes == null) return '—'
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)} ч ${rounded % 60} мин`
}
export const decimal = (value: number | null) => value == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)
