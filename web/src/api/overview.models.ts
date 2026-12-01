import type { Comparison } from './today.models'
export type OverviewMetric = 'efficiency' | 'mood' | 'energy' | 'wellbeing' | 'sleepScore'
export interface OverviewStats extends Comparison {
  sleepScore: number | null
  sleepMinutes: number | null
  counts: Record<OverviewMetric | 'sleepMinutes' | 'bedtime', number>
}
export interface OverviewDay {
  date: string
  mood: number | null
  energy: number | null
  wellbeing: number | null
  efficiency: number | null
  hasNotes: boolean
  bedLocal: string | null
  wakeLocal: string | null
  sleepMinutes: number | null
  sleepScore: number | null
  rings: { tasks: number | null; sleep: number | null; pills: number | null; trackers: number | null }
  actionsGood: number | null
  actionsBad: number | null
}
export interface WeightOverview {
  trackerId: string | null
  target: number
  points: { date: string; value: number }[]
  trendKgPerWeek: number | null
  forecastDate: string | null
  trendLine: { from: { date: string; value: number }; to: { date: string; value: number } } | null
}
