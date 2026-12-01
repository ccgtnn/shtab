import { addDays, format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
export function dayTitle(date: string) {
  const text = format(parseISO(date), 'EEEEEE, d MMMM', { locale: ru })
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const shiftDate = (date: string, amount: number) =>
  format(addDays(parseISO(date), amount), 'yyyy-MM-dd')
export function clock(minutes: number) {
  const n = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`
}
export const decimal = (value: number | null) =>
  value == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)
export const position = (value: number, start: number, end: number) =>
  `${Math.max(0, Math.min(100, ((value - start) / (end - start)) * 100))}%`

// Display only: fact_min and every persisted timer total remain calculated in SQL.
export function timerLabel(start: string | null, now: number) {
  const timestamp = start ? Date.parse(start) : now
  const seconds = Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 1000)) : 0
  const pad = (n: number) => n.toString().padStart(2, '0')
  return seconds < 3600
    ? `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
    : `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}`
}

export function pillUnlockTime(time: string | null) {
  if (!time) return '—'
  return clock(Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) - 60)
}

export function planLabel(minutes: number) {
  if (!minutes) return 'без плана'
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60
  return hours ? `${hours} ч${rest ? ` ${rest} мин` : ''}` : `${rest} мин`
}
