import { z } from 'zod'
import { economyConfig } from '../../meta'
import { uint,daySchema } from '../../infra'
import { stateV20Base,validInventory,word } from './legacy'
export const stateSchema=stateV20Base.extend({
 schemaVersion:z.literal(21),summonPity:uint.max(economyConfig.summon.pityLimit-1),
 factionChest:z.object({eventId:daySchema.nullable(),bought:z.number().int().min(0).max(5),rng:word}).refine(v=>v.eventId!==null||v.bought===0),
}).refine(validInventory)
