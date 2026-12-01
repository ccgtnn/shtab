import { addDays, format, parseISO } from 'date-fns'
export const formatCalendarDate = (date: Date) => format(date, 'dd.MM.yyyy')
export const formatLocalTime = (date: Date, timezone: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(date)
// Logical dates, metrics and summaries belong to SQL, not this display-only module.

export function clock(minutes: number) {
  const n = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${Math.floor(n / 60).toString().padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`
}
export const decimal = (value: number | null) =>
  value == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)
export function duration(minutes: number | null) {
  if (minutes == null) return '—'
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)} ч ${rounded % 60} мин`
}
export const shiftIsoDate = (date: string, days: number) =>
  format(addDays(parseISO(date), days), 'yyyy-MM-dd')
