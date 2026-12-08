import { z } from 'zod'
import { economyConfig } from '../../meta'
import { uint,daySchema } from '../../infra'
import { stateV21Base,validInventory } from './legacy'
export const stateSchema=stateV21Base.extend({schemaVersion:z.literal(22),safe:z.object({
 principal:uint.max(economyConfig.safe.maxPrincipal),rate:uint.min(economyConfig.safe.minRate).max(economyConfig.safe.maxRate),
 accrued:uint,ready:uint,weekStart:daySchema.nullable(),lastDay:daySchema.nullable(),lastNight:daySchema.nullable(),
}).refine(s=>(s.principal>0)===(s.weekStart!==null)&&(s.principal>0||s.accrued===0)&&(!s.weekStart||s.lastDay!==null&&s.weekStart<=s.lastDay))}).refine(validInventory)
