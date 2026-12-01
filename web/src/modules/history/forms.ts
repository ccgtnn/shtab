import { z } from 'zod'
import type { HistoryPayload } from '@/api'
const fileForm = z.object({
  source: z.literal('notion'),
  trackers: z.array(z.json()),
  days: z.array(z.json()),
})
export function parseHistoryFile(text: string): HistoryPayload {
  try {
    return fileForm.parse(JSON.parse(text))
  } catch {
    throw new Error('Неверный JSON-файл истории. Нужны source="notion", списки trackers и days.')
  }
}
export function historyPreview(payload: HistoryPayload) {
  const dates = payload.days
    .flatMap((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return []
      const result = z.iso.date().safeParse(row.date)
      return result.success ? [result.data] : []
    })
    .sort()
  return {
    days: payload.days.length,
    trackers: payload.trackers.length,
    start: dates[0] ?? null,
    end: dates.at(-1) ?? null,
  }
}
