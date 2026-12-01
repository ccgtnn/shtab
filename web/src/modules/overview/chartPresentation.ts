import { shiftIsoDate as shiftDay } from '@/shared'
import { format, parseISO } from 'date-fns'
import type { OverviewStats, OverviewDay, OverviewMetric, WeightOverview } from '@/api'
import type { PlotLabel, PlotSeries, Tone } from '@/shared'

export type ChartPeriod = '7' | '30' | '90' | 'all'
export const chartLines: { key: OverviewMetric; label: string; tone: Tone }[] = [
  { key: 'mood', label: 'Настроение', tone: 'yellow' }, { key: 'energy', label: 'Энергия', tone: 'red' },
  { key: 'wellbeing', label: 'Самочувствие', tone: 'green' }, { key: 'efficiency', label: 'Эффективность', tone: 'purple' },
  { key: 'sleepScore', label: 'Оценка сна', tone: 'blue' },
]
export const dayX = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
export const plotLabels = (days: OverviewDay[]): PlotLabel[] => days.map(day => ({ day: day.date, x: dayX(day.date), label: format(parseISO(day.date), 'dd.MM') }))
export function healthSeries(days: OverviewDay[], selected: OverviewMetric[]): PlotSeries[] {
  return chartLines.filter(line => selected.includes(line.key)).map(line => ({ id: line.key, label: line.label, tone: line.tone,
    points: days.map(day => ({ x: dayX(day.date), y: day[line.key] })) }))
}
export const newestSleepFirst = (days: OverviewDay[]) => [...days].sort((a, b) => b.date.localeCompare(a.date))
export const hasOverviewData = (day: OverviewDay) => day.hasNotes || day.bedLocal != null || day.wakeLocal != null || chartLines.some(line => day[line.key] != null)
  || (day.actionsGood ?? 0) > 0 || (day.actionsBad ?? 0) > 0 || Object.values(day.rings).some(value => value != null && value > 0)
export function rangeStart(today: string, period: ChartPeriod, days: OverviewDay[], weightPoints: { date: string }[] = []) {
  if (period !== 'all') return shiftDay(today, 1 - Number(period))
  return [days.find(hasOverviewData)?.date, weightPoints[0]?.date].filter((date): date is string => date != null).sort()[0] ?? today
}
export function weightSeries(weight: WeightOverview, from: string, to: string): { series: PlotSeries[]; labels: PlotLabel[] } {
  const points = weight.points.filter(point => point.date >= from && point.date <= to)
  if (!points.length && !weight.trendLine) return { series: [], labels: [] }
  const end = weight.forecastDate && weight.forecastDate > to ? weight.forecastDate : to
  const series: PlotSeries[] = [
    { id: 'weight', label: 'Вес', tone: 'blue', showLine: false, showValues: true, pointRadius: 4, points: points.map(point => ({ x: dayX(point.date), y: point.value })) },
    { id: 'goal', label: 'Цель', tone: 'green', pointRadius: 0, points: [{ x: dayX(from), y: weight.target }, { x: dayX(end), y: weight.target }] },
  ]
  if (weight.trendLine) series.push({ id: 'regression', label: 'Тренд', tone: 'purple', pointRadius: 0,
    points: [weight.trendLine.from, weight.trendLine.to].map(point => ({ x: dayX(point.date), y: point.value })) })
  if (weight.forecastDate && weight.trendLine) series.push({ id: 'forecast', label: 'До цели (прогноз)', tone: 'purple', dashed: true, pointRadius: 0,
    points: [{ x: dayX(weight.trendLine.to.date), y: weight.trendLine.to.value }, { x: dayX(weight.forecastDate), y: weight.target }] })
  const dates = [...new Set([from, ...points.map(p => p.date), to, ...(weight.trendLine ? [weight.trendLine.from.date, weight.trendLine.to.date] : []), ...(weight.forecastDate ? [weight.forecastDate] : [])])].sort()
  return { series, labels: dates.map(date => ({ day: date, x: dayX(date), label: format(parseISO(date), 'dd.MM') })) }
}
const number = (value: number | null) => value == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)
export const trendLabel = (value: number | null) => value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 3 }).format(Math.abs(value))} кг/нед`
export function buildAnalysisPrompt(from: string, to: string, days: OverviewDay[], selected: OverviewMetric[], averages: OverviewStats | null): string {
  const lines = chartLines.filter(line => selected.includes(line.key))
  const table = ['Дата; ' + lines.map(line => line.label).join('; '), ...days.map(day => [day.date, ...lines.map(line => number(day[line.key]))].join('; '))]
  const means = lines.map(line => `${line.label}: ${!averages ? 'недоступно' : number(averages[line.key])}`).join('; ')
  return `Проанализируй мои показатели за ${from} — ${to}:\n${table.join('\n')}\n\nСредние за период: ${means}.\nПропуски обозначены «—», это не нули. Недоступные средние не подменены расчётом. Отметь динамику, возможные связи и ограничения данных; предложи несколько практичных наблюдений без медицинских диагнозов.`
}

// Viewport bounds only; regression and forecast coordinates always come from SQL.
export function weightWindow(weight: WeightOverview | null, today: string) {
  if (!today) return { bounds: [0, 0] as [number, number], initial: [0, 0] as [number, number], from: '', end: '' }
  const from = weight?.points[0]?.date ?? today
  const preview = shiftDay(today, 28)
  const end = weight?.forecastDate && weight.forecastDate > preview ? weight.forecastDate : preview
  return { bounds: [dayX(from), dayX(end)] as [number, number], initial: [dayX(from), dayX(preview)] as [number, number], from, end }
}
export const axisDate = (x: number) => !Number.isFinite(x) ? '—' : new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(x * 86400000))
