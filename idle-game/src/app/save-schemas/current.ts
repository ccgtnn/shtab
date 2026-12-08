import { z } from 'zod'
import { stateV23Base,safeV23Schema,validLeveledSafe,validInventory } from './legacy'
export const stateSchema=stateV23Base.extend({schemaVersion:z.literal(24),safe:safeV23Schema.extend({missed:z.boolean()}).refine(validLeveledSafe)}).refine(validInventory)
