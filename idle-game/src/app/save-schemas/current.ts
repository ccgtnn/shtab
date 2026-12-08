import { z } from 'zod'
import { stateV24Base,validInventory } from './legacy'
export const stateSchema=stateV24Base.extend({schemaVersion:z.literal(25),cabins:z.object({version:z.number().int().positive(),data:z.record(z.string(),z.unknown())}).strict()}).refine(validInventory)
