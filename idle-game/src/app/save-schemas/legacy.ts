import { z } from 'zod'
import { boardEffectKinds } from '../../core'
import { itemDefinition, validGift, validWishlist, equipmentLevelCap, safeCapacity,economyConfig } from '../../meta'
import { uint, ratio, daySchema } from '../../infra'
const currencyA = z.enum(['credits','heroXp','essence'])
export const amounts = <T extends z.ZodType>(value: T) => z.object({ credits:value, heroXp:value, essence:value, crystals:value })
const level = z.number().int().min(1).max(35)
export const word = uint.max(4294967295)
const stateV1Schema = z.object({
  schemaVersion: z.literal(1), configVersion: uint.positive(), balances: amounts(uint),
  pendingFractions: amounts(z.number().min(0).lt(1)),
  rng: z.object({ gacha:word, bag:word, combat:word, puzzles:word }),
  bag: z.array(currencyA).max(12),
  compartments: z.object({ bridge:level, synchronizer:level, reactor:level, armory:level, cabins:level, storage:level, engines:level }),
  afkBank:z.number().nonnegative(), afkLastSettledAtMs:uint, lastSeenNowMs:uint, clockRollback:z.boolean(),
  streaks:z.object({ barbell:z.array(daySchema), sleep:z.array(daySchema), bedtime:z.array(daySchema), habits:z.array(daySchema) }),
  trainingCounts:z.record(z.string(),uint), localClaims:z.record(z.string(),ratio),
  habitSlots:z.record(z.string(),currencyA), habitMultipliers:z.record(z.string(),z.number().min(1)),
  maxReachedChapter:uint.positive(), sessionSeed:word, sessionCounter:uint,
})
const brainProgressV2 = z.object({difficulty:z.number().int().min(1).max(100),lastBand:z.enum(['excellent','good','steady','low','poor']).nullable()})
const brainProgress = brainProgressV2.extend({rank:z.number().int().min(1).max(5),highStreak:uint.max(2)})
const stateV2Schema = stateV1Schema.extend({schemaVersion:z.literal(2),brain:z.record(z.string(),brainProgressV2)})
const stateV3Schema = stateV1Schema.extend({schemaVersion:z.literal(3),brain:z.record(z.string(),brainProgress)})
export const round = z.object({ game:z.string(),difficulty:uint.positive().max(100),q:ratio,passedAntiAfk:z.boolean(),durationMs:uint.positive(),rank:uint.positive().max(5).optional() })
const trainingSchema=z.object({id:z.string().min(1),day:daySchema,zone:z.enum(['morning','day','evening','free']),attempt:uint.positive(),games:z.array(z.string()).min(4).max(5),rounds:z.array(round).max(5),reward:amounts(z.number().nonnegative()).nullable()})
const stateV4Schema=stateV3Schema.extend({schemaVersion:z.literal(4),training:trainingSchema.nullable(),zoneCounts:z.record(z.string(),uint)})
export const heroId=z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
const heroProgress=z.object({level:uint.positive().max(100),stars:uint.positive().max(5),
  breakthroughs:z.array(uint.positive().max(95)).max(10),
  invested:z.object({heroXp:uint,credits:uint,essence:uint})})
export const slot=heroId.nullable()
const stateV5Schema=stateV4Schema.extend({schemaVersion:z.literal(5),heroes:z.record(heroId,heroProgress),squad:z.tuple([slot,slot,slot,slot,slot]),shards:uint,lastHeroResetDay:daySchema.nullable()})
export const wishlistSchema=z.array(heroId).max(economyConfig.summon.wishlistLimit).refine(ids=>validWishlist(ids))
const stateV6Schema=stateV5Schema.extend({schemaVersion:z.literal(6),summonPity:uint.max(29),wishlist:wishlistSchema,starterSummonUsed:z.boolean(),summonRng:word,lastSummon:z.array(z.object({id:heroId,kind:z.enum(['new','star','shard'])})).max(economyConfig.summon.batchSize)})
export const campaignStage=z.object({chapter:uint.positive(),stage:uint.positive().max(20)})
const battleUnitBase=z.object({id:z.string().regex(/^[AB]-[0-4]$/),heroId,position:z.enum(['front','back']),stats:z.object({hp:z.number().positive(),attack:z.number().nonnegative(),defense:z.number().nonnegative(),attackSpeed:z.number().nonnegative()}),stars:uint.positive().max(5),level:uint.positive(),scale:z.number().positive(),bossId:heroId.optional(),bossName:z.string().optional(),ultimateHeroId:heroId.optional(),equipmentSpeedBonus:z.number().nonnegative().optional()})
const battleUnitSchema=battleUnitBase.extend({reinforcements:z.array(battleUnitBase.extend({id:z.string().regex(/^A-\d+$/)})).max(economyConfig.heroes.catalog.length).optional()})
const battleReceipt=campaignStage.extend({seed:word,teamA:z.array(battleUnitSchema).min(1).max(5),teamB:z.array(battleUnitSchema).min(1).max(5),winner:z.enum(['A','B','timeout']),durationMs:uint.max(90000),firstClear:z.boolean(),reward:amounts(z.number().nonnegative()),freeSummons:uint.max(1)})
const stateV7Schema=stateV6Schema.extend({schemaVersion:z.literal(7),campaign:campaignStage,campaignRng:word,freeSummons:uint,lastBattle:battleReceipt.nullable()})
const stateV8Schema=stateV7Schema.extend({schemaVersion:z.literal(8),neurosync:z.object({day:daySchema.nullable(),bestQ:ratio}).refine(n=>n.day!==null||n.bestQ===0),training:trainingSchema.extend({neurosyncImproved:z.boolean().optional()}).nullable(),lastBattle:battleReceipt.extend({neuroSync:z.number().min(1).max(1.15)}).nullable()})
const battleReceiptV9=battleReceipt.extend({neuroSync:z.number().min(1).max(1.25),attackMultiplier:z.number().min(1).max(1.15),startingEnergy:z.number().min(0).max(30)})
const stateV9Schema=stateV8Schema.extend({schemaVersion:z.literal(9),lastBattle:battleReceiptV9.nullable()})
const stateV10Schema=stateV9Schema.extend({schemaVersion:z.literal(10),lastBattle:battleReceiptV9.extend({skillRules:z.enum(['legacy','rarity'])}).nullable()})
const chestKind=z.enum(['barbell','ideal_sleep','main_task'])
const chestSchema=z.object({points:uint,log:z.record(daySchema,z.array(chestKind).max(3).refine(kinds=>new Set(kinds).size===kinds.length))})
const stateV11Schema=stateV10Schema.extend({schemaVersion:z.literal(11),chest:chestSchema})
export const itemId=z.string().regex(/^eq-[1-9][0-9]*$/)
export const equipSlot=z.enum(['weapon','armor','shield','booster'])
const baseItem=z.object({id:itemId,slot:equipSlot,rarity:z.enum(['common','rare','epic','legendary','mythic']),level:uint,faction:z.enum(['aurora','abyss','forge','nebula']).optional()})
const validFaction=(i:z.infer<typeof baseItem>)=>Boolean(i.faction)===(i.rarity==='legendary'||i.rarity==='mythic')
const itemV12=baseItem.extend({level:uint.max(10)}).refine(validFaction)
const itemSchema=baseItem.extend({tier:uint.max(4),boundHeroId:heroId.optional(),investedXp:uint}).refine(i=>
 validFaction(i)&&i.level<=equipmentLevelCap(i)&&Boolean(i.boundHeroId)===(i.tier>=3)
 &&(i.tier===0||i.rarity==='mythic'&&i.level===equipmentLevelCap(i)))
function equipmentSchema<T extends typeof itemV12 | typeof itemSchema>(item:T){
 const drop=z.object({item,salvaged:z.boolean(),equipXp:uint})
 return z.object({items:z.array(item).max(200),equipped:z.record(heroId,z.object({weapon:itemId.optional(),armor:itemId.optional(),shield:itemId.optional(),booster:itemId.optional()})),equipXp:uint,rng:word,serial:uint,afkHours:z.number().nonnegative(),lastDrops:z.array(drop),battleDrops:z.array(drop)})
}
type EquipmentAssignments={
 heroes:Record<string,unknown>
 equipment:{items:(z.infer<typeof itemV12>&{boundHeroId?:string})[];serial:number;equipped:Record<string,Partial<Record<z.infer<typeof equipSlot>,string>>>}
}
function validAssignments(s:EquipmentAssignments){
 const items=new Map(s.equipment.items.map(i=>[i.id,i]))
 if(items.size!==s.equipment.items.length||s.equipment.items.some(i=>Number(i.id.slice(3))>s.equipment.serial||i.boundHeroId&&!Object.hasOwn(s.heroes,i.boundHeroId)))return false
 const seen=new Set<string>()
 for(const [hero,slots] of Object.entries(s.equipment.equipped)){
  if(!Object.hasOwn(s.heroes,hero))return false
  for(const [slot,id] of Object.entries(slots)){
   const item=id?items.get(id):undefined
   if(!id||seen.has(id)||item?.slot!==slot||item.boundHeroId&&item.boundHeroId!==hero)return false
   seen.add(id)
  }
 }
 return true
}
const stateV12Base=stateV11Schema.extend({schemaVersion:z.literal(12),equipment:equipmentSchema(itemV12),lastDailyLogin:daySchema.nullable()})
const stateV12Schema=stateV12Base.refine(validAssignments)
const stateV13Base=stateV12Base.extend({schemaVersion:z.literal(13),equipment:equipmentSchema(itemSchema)})
const stateV13Schema=stateV13Base.refine(validAssignments)
const stateV14Base=stateV13Base.extend({schemaVersion:z.literal(14),resonanceLevel:uint.positive().nullable()})
const stateV14Schema=stateV14Base.refine(s=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter))
const stateV15Base=stateV14Base.extend({schemaVersion:z.literal(15),chest:chestSchema.extend({history:z.array(z.object({kind:z.literal('open'),day:daySchema,heroId,points:uint.positive()}))})})
const stateV16Base=stateV15Base.extend({schemaVersion:z.literal(16),towerFloor:uint,towerWinsToday:uint.max(10),towerDay:daySchema.nullable()})
export const inventoryId=z.string().regex(/^(gift|gift-[1-9][0-9]*|ticket|ssr-token|capsule-8|capsule-24|gear-box-epic|gear-box-legendary)$/)
const giftRewardsSchema=z.object({resources:amounts(uint),items:z.record(z.string(),uint.positive()),equipment:z.array(baseItem.pick({slot:true,rarity:true,faction:true}))})
const stateV17Base=stateV16Base.extend({schemaVersion:z.literal(17),inventory:z.record(inventoryId,uint.positive()),inventorySerial:uint,inventoryGifts:z.record(inventoryId,giftRewardsSchema)})

export const validInventory=(s:Omit<z.infer<typeof stateV17Base>,'schemaVersion'>)=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)&&
   Object.entries(s.inventory).every(([id])=>Boolean(itemDefinition(id))&&(id!=='gift'&&!id.startsWith('gift-')||Object.hasOwn(s.inventoryGifts,id)))&&
   Object.entries(s.inventoryGifts).every(([id,gift])=>(id==='gift'||id.startsWith('gift-')&&Number(id.slice(5))<=s.inventorySerial)&&Object.hasOwn(s.inventory,id)&&validGift(gift))
const stateV17Schema=stateV17Base.refine(validInventory)
const battleReceiptV18=battleReceiptV9.extend({neuroSync:z.number().min(1).max(1+economyConfig.neurosync.maxBonus+economyConfig.seasons.mindCap),skillRules:z.enum(['legacy','rarity'])})
const stateV18Base=stateV17Base.extend({schemaVersion:z.literal(18),lastBattle:battleReceiptV18.nullable(),adventClaimed:z.record(z.string().regex(/^[0-9]{4}$/),z.array(uint.min(1).max(14)).max(14).refine(days=>new Set(days).size===days.length)),afkStoredHours:z.number().nonnegative()})
const stateV18Schema=stateV18Base.refine(validInventory)
export const match3Move=z.object({from:uint.max(35),to:uint.max(35),tMs:uint.positive().max(economyConfig.battle.limitMs)})
export const boardZone=z.enum(['morning','day','evening'])
export const battleReceiptV19=battleReceiptV18.extend({
  energyInjections:z.array(z.object({tMs:match3Move.shape.tMs,amount:uint.positive().max(100)})).max(200).optional(),
  boardReward:amounts(z.number().nonnegative()).omit({crystals:true}).extend({equipXp:uint.max(20)}).optional(),
})
export const stateV19Base=stateV18Base.extend({schemaVersion:z.literal(19),lastBattle:battleReceiptV19.nullable()})
const stateV19Schema=stateV19Base.refine(validInventory)

export const stateV20Base=stateV19Base.extend({
  schemaVersion:z.literal(20),
  lastBattle:battleReceiptV19.extend({
    boardEffects:z.array(z.object({tMs:match3Move.shape.tMs,kind:z.enum(boardEffectKinds),amount:z.number().positive().multipleOf(.25)}))
      .max(economyConfig.tower.match3.maxMoves*boardEffectKinds.length).optional(),
    boardMoves:uint.max(economyConfig.tower.match3.maxMoves).optional(),
  }).nullable(),
  towerConsolationsToday:uint.max(economyConfig.tower.match3.consolation.dailyLimit),
  bonusBoards:z.record(z.string().refine(key=>daySchema.safeParse(key.slice(0,10)).success&&/^\d{4}-\d{2}-\d{2}:(morning|day|evening)$/.test(key)),
    amounts(z.number().nonnegative()).extend({crystals:z.literal(0),equipXp:uint.max(economyConfig.bonusBoard.equipXpCap)})),
})

export const stateV21Base=stateV20Base.extend({schemaVersion:z.literal(21),summonPity:uint.max(49),factionChest:z.object({eventId:daySchema.nullable(),bought:uint.max(5),rng:word}).refine(v=>v.eventId!==null||v.bought===0)})

// Frozen v22 wire shape: pending writes keep the old 3000 limit and no level field.
export const safeV22Schema=z.object({
 principal:uint.max(3000),rate:uint.min(economyConfig.safe.minRate).max(economyConfig.safe.maxRate),
 accrued:uint,ready:uint,weekStart:daySchema.nullable(),lastDay:daySchema.nullable(),lastNight:daySchema.nullable(),
})
export const validSafe=(s:z.infer<typeof safeV22Schema>)=>(s.principal>0)===(s.weekStart!==null)&&(s.principal>0||s.accrued===0)&&(!s.weekStart||s.lastDay!==null&&s.weekStart<=s.lastDay)
export const stateV22Base=stateV21Base.extend({schemaVersion:z.literal(22),safe:safeV22Schema.refine(validSafe)})

export const safeV23Schema=safeV22Schema.extend({level:uint.min(economyConfig.safe.startLevel).max(economyConfig.safe.maxLevel),principal:uint})
export const validLeveledSafe=(s:z.infer<typeof safeV23Schema>)=>validSafe(s)&&s.principal<=safeCapacity(s.level)
export const stateV23Base=stateV22Base.extend({schemaVersion:z.literal(23),safe:safeV23Schema.refine(validLeveledSafe)})

export const stateV24Base=stateV23Base.extend({schemaVersion:z.literal(24),safe:safeV23Schema.extend({missed:z.boolean()}).refine(validLeveledSafe)})
export const legacyStateSchemas = [stateV1Schema,stateV2Schema,stateV3Schema,stateV4Schema,stateV5Schema,stateV6Schema,stateV7Schema,stateV8Schema,stateV9Schema,stateV10Schema,stateV11Schema,stateV12Schema,stateV13Schema,stateV14Schema,stateV15Base.refine(s=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)),stateV16Base.refine(s=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)),stateV17Schema,stateV18Schema,stateV19Schema,stateV20Base.refine(validInventory),stateV21Base.refine(validInventory),stateV22Base.refine(validInventory),stateV23Base.refine(validInventory),stateV24Base.refine(validInventory)] as const
