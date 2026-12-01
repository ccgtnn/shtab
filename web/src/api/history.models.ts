import type { JsonValue } from './today.models'
export type HistoryPayload = {
  source: 'notion'
  trackers: JsonValue[]
  days: JsonValue[]
}
export interface HistoryResult {
  daysAdded: number
  daysUpdated: number
  sleepAdded: number
  entriesAdded: number
  trackersCreated: number
  skipped: number
  errors: { section: 'days' | 'trackers' | 'payload'; index: number; message: string }[]
}
