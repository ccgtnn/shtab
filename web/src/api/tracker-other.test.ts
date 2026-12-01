import { expect, it } from 'vitest'
import { mapTracker } from './today'
const row = {
  id: 'tracker-a',
  name: 'Трекер А',
  kind: 'check',
  grp: 'other',
  impact: 1,
  schedule_type: 'daily',
  schedule_days: [],
  time_of_day: null,
  unit: null,
  starts_on: '2025-01-01',
}
it('maps other trackers without accepting an unknown group', () => {
  expect(mapTracker(row).group).toBe('other')
  expect(() => mapTracker({ ...row, grp: 'unknown' })).toThrow('тип трекера')
})
