import { z } from 'zod'
export const numberForm = z.object({ value: z.coerce.number().finite() })
