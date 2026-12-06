import { z } from 'zod'
export const trackerForm = z
  .object({
    name: z.string().trim().min(1, 'Введите название').max(200),
    kind: z.enum(['check', 'number', 'scale']),
    group: z.enum(['pills', 'habits', 'body', 'symptoms', 'other']),
    impact: z.coerce.number().int().min(-3).max(3),
    scheduleType: z.enum(['daily', 'weekdays', 'weekly', 'interval', 'after_done']),
    intervalDays: z.coerce.number().int().min(1).max(3650).default(3),
    scheduleDays: z.array(z.number().int().min(1).max(7)),
    time: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/)]),
    unit: z.string().max(40),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((v) => !['weekdays', 'weekly'].includes(v.scheduleType) || v.scheduleDays.length > 0, {
    message: 'Выберите дни недели',
    path: ['scheduleDays'],
  })
