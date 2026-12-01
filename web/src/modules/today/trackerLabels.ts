import type { TrackerGroup } from '@/api'
export const trackerGroups = {
  pills: 'Таблетки',
  habits: 'Привычки',
  body: 'Тело',
  symptoms: 'Симптомы',
  other: 'Прочее',
} satisfies Record<TrackerGroup, string>
