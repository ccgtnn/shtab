import { z } from 'zod'
export const taskForm = z.object({
  title: z.string().trim().min(1, 'Введите название').max(500),
  plan: z.union([z.literal(''), z.coerce.number().int().min(0).max(240).multipleOf(5)]),
})
export const actionForm = z.object({
  text: z.string().trim().min(1, 'Введите действие').max(2000),
  kind: z.enum(['good', 'bad']),
  time: z.string().regex(/^\d{2}:\d{2}$/),
})
export const numberForm = z.object({ value: z.coerce.number().finite() })
export const trackerForm = z
  .object({
    name: z.string().trim().min(1, 'Введите название').max(200),
    kind: z.enum(['check', 'number', 'scale']),
    group: z.enum(['pills', 'habits', 'body', 'symptoms', 'other']),
    impact: z.coerce.number().int().min(-3).max(3),
    scheduleType: z.enum(['daily', 'weekdays', 'weekly']),
    scheduleDays: z.array(z.number().int().min(1).max(7)),
    time: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/)]),
    unit: z.string().max(40),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((v) => v.scheduleType === 'daily' || v.scheduleDays.length > 0, {
    message: 'Выберите дни недели',
    path: ['scheduleDays'],
  })

// Normalize existing form drafts to the slider bounds; no database change occurs until Save.
export function taskPlanInput(value: unknown) {
  const minutes = Number(value)
  return Number.isFinite(minutes) ? Math.min(240, Math.max(0, Math.round(minutes / 5) * 5)) : 0
}
