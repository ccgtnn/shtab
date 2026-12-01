import type { TrackerGroup, TrackerKind } from './today.models'
export type TrackerState = 'done' | 'missed' | 'unmarked' | 'not_due' | 'future'
export interface TrackerCell { date: string; due: boolean; state: TrackerState; bool: boolean | null; number: number | null; note: string; entryId?: string }
export interface TrackerStats {
  id: string; name: string; group: TrackerGroup; kind: TrackerKind; impact: number
  dueDays: number; doneDays: number; missedDays: number; unmarkedDays: number
  currentStreak: number | null; bestStreak: number | null
}
export interface Discipline { score: number | null; helpfulRatio: number | null; harmfulRatio: number | null; days: 7 | 30 }
