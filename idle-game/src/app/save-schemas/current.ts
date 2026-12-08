import { z } from 'zod'
import { economyConfig,safeCapacity } from '../../meta'
import { uint } from '../../infra'
import { stateV22Base,safeV22Schema,validSafe,validInventory } from './legacy'
export const stateSchema=stateV22Base.extend({schemaVersion:z.literal(23),safe:safeV22Schema.extend({
 level:uint.min(economyConfig.safe.startLevel).max(economyConfig.safe.maxLevel),principal:uint,
}).refine(s=>validSafe(s)&&s.principal<=safeCapacity(s.level))}).refine(validInventory)
