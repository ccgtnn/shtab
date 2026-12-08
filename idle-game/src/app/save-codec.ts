import { boardEffectKinds } from '../core'
import { z } from 'zod'
import { itemDefinition, validGift, migrateEnvelope, CURRENT_SCHEMA, validWishlist, equipmentLevelCap, economyConfig, type SaveState, type Command, type WireSaveState } from '../meta'
import { afkStatusSchema, FutureSchema, uint, ratio, daySchema, cachedFeedDaySchema, claimSchema, claimedSchema, sessionSchema, type CacheRecord } from '../infra'
const currencyA = z.enum(['credits','heroXp','essence'])
const amounts = <T extends z.ZodType>(value: T) => z.object({ credits:value, heroXp:value, essence:value, crystals:value })
const level = z.number().int().min(1).max(35)
const word = uint.max(4294967295)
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
const round = z.object({ game:z.string(),difficulty:uint.positive().max(100),q:ratio,passedAntiAfk:z.boolean(),durationMs:uint.positive(),rank:uint.positive().max(5).optional() })
const trainingSchema=z.object({id:z.string().min(1),day:daySchema,zone:z.enum(['morning','day','evening','free']),attempt:uint.positive(),games:z.array(z.string()).min(4).max(5),rounds:z.array(round).max(5),reward:amounts(z.number().nonnegative()).nullable()})
const stateV4Schema=stateV3Schema.extend({schemaVersion:z.literal(4),training:trainingSchema.nullable(),zoneCounts:z.record(z.string(),uint)})
const heroId=z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
const heroProgress=z.object({level:uint.positive().max(100),stars:uint.positive().max(5),
  breakthroughs:z.array(uint.positive().max(95)).max(10),
  invested:z.object({heroXp:uint,credits:uint,essence:uint})})
const slot=heroId.nullable()
const stateV5Schema=stateV4Schema.extend({schemaVersion:z.literal(5),heroes:z.record(heroId,heroProgress),squad:z.tuple([slot,slot,slot,slot,slot]),shards:uint,lastHeroResetDay:daySchema.nullable()})
const wishlistSchema=z.array(heroId).max(economyConfig.summon.wishlistLimit).refine(ids=>validWishlist(ids))
const stateV6Schema=stateV5Schema.extend({schemaVersion:z.literal(6),summonPity:uint.max(economyConfig.summon.pityLimit-1),wishlist:wishlistSchema,starterSummonUsed:z.boolean(),summonRng:word,lastSummon:z.array(z.object({id:heroId,kind:z.enum(['new','star','shard'])})).max(economyConfig.summon.batchSize)})
const campaignStage=z.object({chapter:uint.positive(),stage:uint.positive().max(20)})
const battleUnitSchema=z.object({id:z.string().regex(/^[AB]-[0-4]$/),heroId,position:z.enum(['front','back']),stats:z.object({hp:z.number().positive(),attack:z.number().nonnegative(),defense:z.number().nonnegative(),attackSpeed:z.number().nonnegative()}),stars:uint.positive().max(5),level:uint.positive(),scale:z.number().positive(),bossId:heroId.optional(),bossName:z.string().optional(),ultimateHeroId:heroId.optional(),equipmentSpeedBonus:z.number().nonnegative().optional()})
const battleReceipt=campaignStage.extend({seed:word,teamA:z.array(battleUnitSchema).min(1).max(5),teamB:z.array(battleUnitSchema).min(1).max(5),winner:z.enum(['A','B','timeout']),durationMs:uint.max(90000),firstClear:z.boolean(),reward:amounts(z.number().nonnegative()),freeSummons:uint.max(1)})
const stateV7Schema=stateV6Schema.extend({schemaVersion:z.literal(7),campaign:campaignStage,campaignRng:word,freeSummons:uint,lastBattle:battleReceipt.nullable()})
const stateV8Schema=stateV7Schema.extend({schemaVersion:z.literal(8),neurosync:z.object({day:daySchema.nullable(),bestQ:ratio}).refine(n=>n.day!==null||n.bestQ===0),training:trainingSchema.extend({neurosyncImproved:z.boolean().optional()}).nullable(),lastBattle:battleReceipt.extend({neuroSync:z.number().min(1).max(1.15)}).nullable()})
const battleReceiptV9=battleReceipt.extend({neuroSync:z.number().min(1).max(1.25),attackMultiplier:z.number().min(1).max(1.15),startingEnergy:z.number().min(0).max(30)})
const stateV9Schema=stateV8Schema.extend({schemaVersion:z.literal(9),lastBattle:battleReceiptV9.nullable()})
const stateV10Schema=stateV9Schema.extend({schemaVersion:z.literal(10),lastBattle:battleReceiptV9.extend({skillRules:z.enum(['legacy','rarity'])}).nullable()})
const chestKind=z.enum(['barbell','ideal_sleep','main_task'])
const chestSchema=z.object({points:uint,log:z.record(daySchema,z.array(chestKind).max(3).refine(kinds=>new Set(kinds).size===kinds.length))})
const stateV11Schema=stateV10Schema.extend({schemaVersion:z.literal(11),chest:chestSchema})
const itemId=z.string().regex(/^eq-[1-9][0-9]*$/)
const equipSlot=z.enum(['weapon','armor','shield','booster'])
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
const inventoryId=z.string().regex(/^(gift|gift-[1-9][0-9]*|ticket|ssr-token|capsule-8|capsule-24|gear-box-epic|gear-box-legendary)$/)
const giftRewardsSchema=z.object({resources:amounts(uint),items:z.record(z.string(),uint.positive()),equipment:z.array(baseItem.pick({slot:true,rarity:true,faction:true}))})
const stateV17Base=stateV16Base.extend({schemaVersion:z.literal(17),inventory:z.record(inventoryId,uint.positive()),inventorySerial:uint,inventoryGifts:z.record(inventoryId,giftRewardsSchema)})

const validInventory=(s:Omit<z.infer<typeof stateV17Base>,'schemaVersion'>)=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)&&
   Object.entries(s.inventory).every(([id])=>Boolean(itemDefinition(id))&&(id!=='gift'&&!id.startsWith('gift-')||Object.hasOwn(s.inventoryGifts,id)))&&
   Object.entries(s.inventoryGifts).every(([id,gift])=>(id==='gift'||id.startsWith('gift-')&&Number(id.slice(5))<=s.inventorySerial)&&Object.hasOwn(s.inventory,id)&&validGift(gift))
const stateV17Schema=stateV17Base.refine(validInventory)
const battleReceiptV18=battleReceiptV9.extend({neuroSync:z.number().min(1).max(1+economyConfig.neurosync.maxBonus+economyConfig.seasons.mindCap),skillRules:z.enum(['legacy','rarity'])})
const stateV18Base=stateV17Base.extend({schemaVersion:z.literal(18),lastBattle:battleReceiptV18.nullable(),adventClaimed:z.record(z.string().regex(/^[0-9]{4}$/),z.array(uint.min(1).max(14)).max(14).refine(days=>new Set(days).size===days.length)),afkStoredHours:z.number().nonnegative()})
const stateV18Schema=stateV18Base.refine(validInventory)
const match3Move=z.object({from:uint.max(35),to:uint.max(35),tMs:uint.positive().max(economyConfig.battle.limitMs)})
const boardZone=z.enum(['morning','day','evening'])
const battleReceiptV19=battleReceiptV18.extend({
  energyInjections:z.array(z.object({tMs:match3Move.shape.tMs,amount:uint.positive().max(100)})).max(200).optional(),
  boardReward:amounts(z.number().nonnegative()).omit({crystals:true}).extend({equipXp:uint.max(20)}).optional(),
})
const stateV19Base=stateV18Base.extend({schemaVersion:z.literal(19),lastBattle:battleReceiptV19.nullable()})
const stateV19Schema=stateV19Base.refine(validInventory)
const stateSchema=stateV19Base.extend({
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

const wireSchema = z.union([stateV1Schema,stateV2Schema,stateV3Schema,stateV4Schema,stateV5Schema,stateV6Schema,stateV7Schema,stateV8Schema,stateV9Schema,stateV10Schema,stateV11Schema,stateV12Schema,stateV13Schema,stateV14Schema,stateV15Base.refine(s=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)),stateV16Base.refine(s=>validAssignments(s)&&(s.resonanceLevel!==null)===(s.maxReachedChapter>=economyConfig.resonance.chapter)),stateV17Schema,stateV18Schema,stateV19Schema,stateSchema])
export function decodeState(data: unknown, version: number): SaveState {
  if (version > CURRENT_SCHEMA) throw new FutureSchema()
  const validated = wireSchema.parse(data)
  if (validated.schemaVersion !== version) throw new Error('Invalid schema version')
  const migrated = migrateEnvelope({ schemaVersion: version, savedAtMs: 0, data:validated })
  if (!migrated.ok) throw new Error(migrated.error)
  return stateSchema.parse(migrated.value.data)
}
const commandSchema = z.discriminatedUnion('type', [
  z.object({type:z.literal('bonus-board'),day:daySchema,zone:boardZone,moves:z.array(match3Move.extend({
    tMs:uint.max(economyConfig.bonusBoard.baseMs+economyConfig.bonusBoard.extraMsCap),
  })).max(economyConfig.bonusBoard.maxMoves)}),
  z.object({type:z.literal('claim-advent'),day:uint.min(1).max(14)}),
  z.object({type:z.literal('open-item'),itemId:inventoryId,count:uint.positive().optional(),heroId:heroId.optional()}),
  z.object({type:z.literal('tower-battle'),floor:uint.positive(),moves:z.array(match3Move).max(economyConfig.tower.match3.maxMoves).optional()}),
  z.object({type:z.literal('daily-login')}),
  z.object({type:z.literal('resonance-upgrade'),levels:z.union([z.literal(1),z.literal(10)])}),
  z.object({type:z.literal('equip'),heroId,itemId}),
  z.object({type:z.literal('unequip'),heroId,slot:equipSlot}),
  z.object({type:z.literal('upgrade-equipment'),itemId}),
  z.object({type:z.literal('refine-equipment'),itemId,sacrificeId:itemId,targetTier:uint.min(1).max(4)}),
  z.object({type:z.literal('dismantle'),ids:z.array(itemId).min(1).max(200)}),
  z.object({type:z.literal('equip-best-squad')}),
  z.object({type:z.literal('equip-best-hero'),heroId}),
  z.object({type:z.literal('START_TRAINING'),id:z.string().min(1),day:daySchema,correctedNowMs:uint,attempt:uint.positive(),games:z.array(z.string()).min(4).max(5).optional()}),
  z.object({type:z.literal('TRAINING_ROUND'),id:z.string().min(1),index:uint.max(4),game:z.string(),round:round.omit({game:true}).extend({interrupted:z.boolean()}),serverToday:daySchema.optional(),claimed:z.array(claimedSchema).optional()}),
  z.object({type:z.literal('RECORD_PRACTICE'),day:daySchema,game:z.string(),round:round.omit({game:true}).extend({interrupted:z.boolean(),rank:uint.positive().max(5).optional()})}),
  z.object({ type:z.literal('COMPLETE_TRAINING'),day:daySchema,serverToday:daySchema.optional(),rounds:z.array(round).length(4) }),
  z.object({ type:z.literal('CLAIM_SHTAB_DAY'),day:daySchema,feedDay:cachedFeedDaySchema,claimed:z.array(claimedSchema),serverToday:daySchema }),
  z.object({type:z.literal('squad-set'),slots:z.tuple([slot,slot,slot,slot,slot])}),
  campaignStage.extend({type:z.literal('battle-start'),seed:word}),
  campaignStage.extend({type:z.literal('battle-resolve'),seed:word}),
  z.object({type:z.literal('summon-free')}),
  z.object({type:z.literal('summon-1')}),
  z.object({type:z.literal('summon-10')}),
  z.object({type:z.literal('summon-starter')}),
  z.object({type:z.literal('wishlist-set'),ids:wishlistSchema}),
  z.object({type:z.literal('shard-buy'),id:heroId}),
  z.object({type:z.literal('claim-chest'),heroId}),
  z.object({type:z.literal('hero-level-up'),id:heroId}),
  z.object({type:z.literal('hero-breakthrough'),id:heroId}),
  z.object({type:z.literal('hero-reset'),id:heroId}),
  z.object({type:z.literal('dev-grant-hero'),id:heroId}),
  z.object({ type:z.literal('COLLECT_AFK') }),
  z.object({ type:z.literal('UPGRADE_COMPARTMENT'),id:z.enum(['bridge','synchronizer','reactor','armory','cabins','storage','engines']) }),
])
const cacheSchema = z.object({
  snapshot:z.object({version:uint,schemaVersion:uint.positive().nullable(),state:wireSchema.nullable(),claims:z.array(claimedSchema)}),
  initial:wireSchema,
  pendingCommands:z.array(z.object({command:commandSchema,nowMs:uint,currentDay:daySchema.optional()})),
  attempt:z.object({key:z.string().uuid(),eventAt:z.string().datetime(),count:uint.positive(),payload:z.object({
    sleep_rules_version:z.literal(2).optional(),status:afkStatusSchema.optional(),expected_version:uint,schema_version:uint.min(1).max(CURRENT_SCHEMA),state:wireSchema,claims:z.array(claimSchema),sessions:z.array(sessionSchema),
  })}).nullable(),
})
function checkFuture(raw: unknown) {
  if (!raw || typeof raw !== 'object') return
  const data = raw as { snapshot?: { schemaVersion?: number; state?: { schemaVersion?: number } }; initial?: { schemaVersion?: number }; attempt?: { payload?: { schema_version?: number; state?: {schemaVersion?:number} } } }
  if ([data.snapshot?.schemaVersion,data.snapshot?.state?.schemaVersion,data.initial?.schemaVersion,data.attempt?.payload?.schema_version,data.attempt?.payload?.state?.schemaVersion].some(v => typeof v === 'number' && v > CURRENT_SCHEMA)) throw new FutureSchema()
}
export function decodeCache(raw: unknown): CacheRecord<SaveState,Command,WireSaveState> {
  checkFuture(raw)
  const record = cacheSchema.parse(raw)
  if (record.snapshot.state === null ? record.snapshot.version !== 0 || record.snapshot.schemaVersion !== null
    : record.snapshot.version === 0 || record.snapshot.schemaVersion === null) throw new Error('Invalid cached snapshot')
  if (record.attempt && (record.attempt.count > record.pendingCommands.length || record.attempt.payload.expected_version !== record.snapshot.version || record.attempt.payload.schema_version !== record.attempt.payload.state.schemaVersion)) throw new Error('Invalid cached attempt')
  return {...record,initial:decodeState(record.initial,record.initial.schemaVersion),snapshot:{...record.snapshot,
    schemaVersion:record.snapshot.state?CURRENT_SCHEMA:null,
    state:record.snapshot.state?decodeState(record.snapshot.state,record.snapshot.schemaVersion!):null}}
}
