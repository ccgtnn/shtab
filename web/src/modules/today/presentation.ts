import { format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
export function dayTitle(date: string) {
  const text = format(parseISO(date), 'EEEEEE, d MMMM', { locale: ru })
  return text.charAt(0).toUpperCase() + text.slice(1)
}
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


export function planLabel(minutes: number) {
  if (!minutes) return 'без плана'
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60
  return hours ? `${hours} ч${rest ? ` ${rest} мин` : ''}` : `${rest} мин`
}
