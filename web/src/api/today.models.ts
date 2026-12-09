export type TrackerKind = 'check' | 'number' | 'scale'
export type TrackerGroup = 'pills' | 'habits' | 'body' | 'symptoms' | 'other'
export type ComparePeriod = 'day' | 'week' | 'month' | 'all'
export interface Tracker {
  id: string
  name: string
  kind: TrackerKind
  group: TrackerGroup
  impact: number
  scheduleType: 'daily' | 'weekdays' | 'weekly' | 'interval' | 'after_done'
  intervalDays?: number | null
  scheduleDays: number[]
  unlockAt?: string | null
  time: string | null
  unit: string | null
  startsOn: string
  marked: boolean
  bool: boolean | null
  number: number | null
  available: boolean
  note?: string
}
export interface Task {
  id: string
  title: string
  main: boolean
  weight: number
  doneAt: string | null
  timerStartedAt: string | null
  planMin: number | null
  factMin: number | null
}
export interface RunningTask extends Task {
  date: string | null
}
export interface Action {
  id: string
  text: string
  kind: 'good' | 'bad'
  time: string
  minute: number
}
export interface DayRatings {
  mood: number | null
  energy: number | null
  wellbeing: number | null
  efficiency: number | null
  note: string
  notes?: string
}
export interface SleepRecord {
  id: string
  bedMinute: number
  wakeMinute: number
  score?: number | null
  targetBedtime?: string
  targetWake?: string
  duration: number | null
  segments: { from: number; to: number; tone: string }[]
}
export interface TodaySnapshot {
  date: string
  today: string
  serverNow: string
  localTime: string
  ratingsAvailable: boolean
  settings: { timezone: string; boundary: number; targetBedtime: string; targetWake?: string }
  day: DayRatings | null
  sleep: SleepRecord | null
  mainTaskDone: boolean
  rings: { tasks: number; sleep: number; pills: number; trackers: number }
  trackers: Tracker[]
  tasks: Task[]
  inbox: Task[]
  actions: Action[]
  actionAxisEnd: number
}
export interface Comparison {
  mood: number | null
  energy: number | null
  wellbeing: number | null
  efficiency: number | null
  bedtime: number | null
}
export type JsonValue =
  | null
  | string
  | number
  | boolean
  | JsonValue[]
  | { [key: string]: JsonValue | undefined }
export interface WriteOperation {
  id: string
  userId: string
  date: string
  kind: string
  body: { [key: string]: JsonValue | undefined }
  eventAt: string
  module: 'today-v1a' | 'tracker-v1a' | 'gym-v1' | 'money-v4a' | 'gym-bodyweight'
}
