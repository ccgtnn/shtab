import type { TodaySnapshot } from '@/api'
export function snapshot(date = '2025-01-08'): TodaySnapshot {
  return {
    date,
    today: '2025-01-08',
    serverNow: '2025-01-08T12:00:00Z',
    localTime: '12:00:00',
    ratingsAvailable: date < '2025-01-08',
    settings: { timezone: 'UTC', boundary: 4, targetBedtime: '23:00:00' },
    day: null,
    sleep: null,
    mainTaskDone:false,
    rings: { tasks: 0.75, sleep: 0.5, pills: 0, trackers: 0 },
    trackers: [],
    tasks: [],
    inbox: [],
    actions: [],
    actionAxisEnd: 1680,
  }
}
