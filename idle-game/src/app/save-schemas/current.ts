import { z } from 'zod'
import { daySchema,uint } from '../../infra'
import { stateV24Base,validInventory,amounts } from './legacy'
export const stateV25Schema=stateV24Base.extend({schemaVersion:z.literal(25),cabins:z.object({version:z.number().int().positive(),data:z.record(z.string(),z.unknown())}).strict()})

const rewardEntry=z.object({day:daySchema,source:z.string().min(1),count:z.number().int().positive(),lastAtMs:uint,amounts:amounts(uint),factDay:daySchema.optional(),items:z.array(z.object({kind:z.enum(['item','hero','equipment']),id:z.string().min(1),count:z.number().int().positive()}))})
export const stateSchema=stateV25Schema.extend({schemaVersion:z.literal(26),rewardLog:z.array(rewardEntry).max(400)}).refine(validInventory)

export const legacyStateV25Schema=stateV25Schema.refine(validInventory)
