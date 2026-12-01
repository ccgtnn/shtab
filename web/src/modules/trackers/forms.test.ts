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
