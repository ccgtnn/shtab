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
