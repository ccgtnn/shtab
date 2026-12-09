import { z } from 'zod'
export const taskForm = z.object({
  weight:z.number().int().min(1).max(3).default(1),
  title: z.string().trim().min(1, 'Введите название').max(500),
  plan: z.union([z.literal(''), z.coerce.number().int().min(0).max(240).multipleOf(5)]),
})
export const actionForm = z.object({
  text: z.string().trim().min(1, 'Введите действие').max(2000),
  kind: z.enum(['good', 'bad']),
  time: z.string().regex(/^\d{2}:\d{2}$/),
})
// Normalize existing form drafts to the slider bounds; no database change occurs until Save.
export function taskPlanInput(value: unknown) {
  const minutes = Number(value)
  return Number.isFinite(minutes) ? Math.min(240, Math.max(0, Math.round(minutes / 5) * 5)) : 0
}
