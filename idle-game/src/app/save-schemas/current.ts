import { z } from 'zod'
import { boardEffectKinds } from '../../core'
import { economyConfig } from '../../meta'
import { uint, daySchema } from '../../infra'
import { stateV19Base, battleReceiptV19, validInventory, match3Move, amounts } from './legacy'
export const stateSchema=stateV19Base.extend({
  schemaVersion:z.literal(20),
  lastBattle:battleReceiptV19.extend({
    boardEffects:z.array(z.object({tMs:match3Move.shape.tMs,kind:z.enum(boardEffectKinds),amount:z.number().positive().multipleOf(.25)}))
      .max(economyConfig.tower.match3.maxMoves*boardEffectKinds.length).optional(),
    boardMoves:uint.max(economyConfig.tower.match3.maxMoves).optional(),
  }).nullable(),
  towerConsolationsToday:uint.max(economyConfig.tower.match3.consolation.dailyLimit),
  bonusBoards:z.record(z.string().refine(key=>daySchema.safeParse(key.slice(0,10)).success&&/^\d{4}-\d{2}-\d{2}:(morning|day|evening)$/.test(key)),
    amounts(z.number().nonnegative()).extend({crystals:z.literal(0),equipXp:uint.max(economyConfig.bonusBoard.equipXpCap)})),
}).refine(validInventory)
