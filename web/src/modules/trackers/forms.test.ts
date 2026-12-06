import { expect, it } from 'vitest'
import { trackerForm } from './forms'
it('requires weekdays for a weekly schedule', () => {
    expect(
      trackerForm.safeParse({
        name: 'Привычка Б',
        kind: 'check',
        group: 'habits',
        impact: 1,
        scheduleType: 'weekly',
        scheduleDays: [],
        time: '',
        unit: '',
        startsOn: '2025-01-01',
      }).success,
    ).toBe(false)

})

it('accepts interval schedules without weekdays and rejects invalid intervals', () => {
  const form = { name: 'Тест', kind: 'check', group: 'habits', impact: 1, scheduleDays: [], time: '', unit: '', startsOn: '2025-01-01' }
  for (const scheduleType of ['interval', 'after_done']) {
    expect(trackerForm.safeParse({ ...form, scheduleType, intervalDays: 3 }).success).toBe(true)
    for (const intervalDays of [0, -1, 1.5, 3651]) {
      expect(trackerForm.safeParse({ ...form, scheduleType, intervalDays }).success).toBe(false)
    }
  }
})
