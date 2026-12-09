import { z } from 'zod'
import { daySchema,uint } from '../../infra'
import { stateV24Base,validInventory,amounts } from './legacy'
export const stateV25Schema=stateV24Base.extend({schemaVersion:z.literal(25),cabins:z.object({version:z.number().int().positive(),data:z.record(z.string(),z.unknown())}).strict()})

const rewardEntry=z.object({day:daySchema,source:z.string().min(1),count:z.number().int().positive(),lastAtMs:uint,amounts:amounts(uint),factDay:daySchema.optional(),items:z.array(z.object({kind:z.enum(['item','hero','equipment']),id:z.string().min(1),count:z.number().int().positive()}))})
export const stateV26Schema=stateV25Schema.extend({schemaVersion:z.literal(26),rewardLog:z.array(rewardEntry).max(400)})
export const legacyStateV26Schema=stateV26Schema.refine(validInventory)
export const stateV27Schema=stateV26Schema.extend({schemaVersion:z.literal(27),events:z.object({version:z.number().int().positive(),data:z.record(z.string(),z.unknown())}).strict()})
export const legacyStateV27Schema=stateV27Schema.refine(validInventory)
export const stateSchema=stateV27Schema.extend({schemaVersion:z.literal(28)}).refine(validInventory)

export const legacyStateV25Schema=stateV25Schema.refine(validInventory)
