import { format } from 'date-fns'
export const formatCalendarDate = (date: Date) => format(date, 'dd.MM.yyyy')
export const formatLocalTime = (date: Date, timezone: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(date)
// Logical dates, metrics and summaries belong to SQL, not this display-only module.
