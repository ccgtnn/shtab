import { z } from 'zod'
import { upgradeEvents,EVENTS_VERSION,upgradeCabins,CABINS_VERSION } from '../meta'
import { migrateEnvelope, CURRENT_SCHEMA, economyConfig, type SaveState, type Command, type WireSaveState } from '../meta'
import { afkStatusSchema, FutureSchema, uint, daySchema, cachedFeedDaySchema, claimSchema, claimedSchema, sessionSchema, type CacheRecord } from '../infra'
import { stateSchema,legacyStateV25Schema,legacyStateV26Schema,legacyStateV27Schema } from './save-schemas/current'
import { legacyStateSchemas, round, heroId, slot, wishlistSchema, campaignStage, word, itemId, equipSlot, inventoryId, match3Move, boardZone } from './save-schemas/legacy'

const wireSchema = z.union([...legacyStateSchemas,legacyStateV25Schema,legacyStateV26Schema,legacyStateV27Schema,stateSchema])

function checkFutureEvents(data:unknown){
 if(!data||typeof data!=='object')return
 const state=data as {schemaVersion?:number;events?:{version?:number}}
 if((state.schemaVersion??0)>=27&&typeof state.events?.version==='number'&&state.events.version>EVENTS_VERSION)throw new FutureSchema()
}
function checkFutureCabins(data: unknown) {
 if (!data || typeof data !== 'object') return
 const state = data as {schemaVersion?:number;cabins?:{version?:number}}
 if ((state.schemaVersion??0) >= 25 && typeof state.cabins?.version === 'number' && state.cabins.version > CABINS_VERSION) throw new FutureSchema()
}
export function decodeState(data: unknown, version: number): SaveState {
  if (version > CURRENT_SCHEMA) throw new FutureSchema()
  checkFutureEvents(data)
  checkFutureCabins(data)
  const validated = wireSchema.parse(data)
  if (validated.schemaVersion !== version) throw new Error('Invalid schema version')
  const migrated = migrateEnvelope({ schemaVersion: version, savedAtMs: 0, data:validated })
  if (!migrated.ok) throw new Error(migrated.error)
  const state=stateSchema.parse(migrated.value.data)
  checkFutureEvents(state)
  checkFutureCabins(state)
  return {...state,cabins:upgradeCabins(state.cabins),events:upgradeEvents(state.events)}
}
const safeNight=z.object({day:daySchema,sleep_logged:z.boolean(),bed_before_target:z.boolean(),wake_before_target:z.boolean().optional()})
const safeFeed=z.object({today:safeNight,yesterday:safeNight})
const commandSchema = z.discriminatedUnion('type', [
  z.object({type:z.literal('tree-light'),day:daySchema}),
  z.object({type:z.literal('cabins'),action:z.unknown()}),
  z.object({type:z.literal('safe-upgrade'),levels:z.union([z.literal(1),z.literal(10)]),expectedLevel:uint.max(economyConfig.safe.maxLevel),feed:safeFeed.optional()}),
  z.object({type:z.literal('safe-settle'),feed:safeFeed.optional()}),
  z.object({type:z.literal('safe-deposit'),amount:uint.positive(),expectedPrincipal:uint.optional(),feed:safeFeed.optional()}),
  z.object({type:z.literal('safe-withdraw'),expectedPrincipal:uint.optional(),feed:safeFeed.optional()}),
  z.object({type:z.literal('safe-collect'),expectedReady:uint.optional(),feed:safeFeed.optional()}),
  z.object({type:z.literal('faction-chest-buy'),eventId:daySchema,index:uint.max(4)}),
  z.object({type:z.literal('open-gifts')}),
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
const pendingSchema=z.object({command:commandSchema,nowMs:uint,currentDay:daySchema.optional()})
const outdatedNotice='Часть несинхронизированных действий устарела после обновления и не применена'
const cacheSchema = z.object({
  notice:z.literal(outdatedNotice).optional(),
  snapshot:z.object({version:uint,schemaVersion:uint.positive().nullable(),state:wireSchema.nullable(),claims:z.array(claimedSchema)}),
  initial:wireSchema,
  pendingCommands:z.array(z.unknown()),
  attempt:z.object({key:z.string().uuid(),eventAt:z.string().datetime(),count:uint,payload:z.object({
    sleep_rules_version:z.literal(2).optional(),status:afkStatusSchema.optional(),expected_version:uint,schema_version:uint.min(1).max(CURRENT_SCHEMA),state:wireSchema,claims:z.array(claimSchema),sessions:z.array(sessionSchema),
  })}).nullable(),
})
function checkFuture(raw: unknown) {
  if (!raw || typeof raw !== 'object') return
  const data = raw as { snapshot?: { schemaVersion?: number; state?: { schemaVersion?: number } }; initial?: { schemaVersion?: number }; attempt?: { payload?: { schema_version?: number; state?: {schemaVersion?:number} } } }
  if ([data.snapshot?.schemaVersion,data.snapshot?.state?.schemaVersion,data.initial?.schemaVersion,data.attempt?.payload?.schema_version,data.attempt?.payload?.state?.schemaVersion].some(v => typeof v === 'number' && v > CURRENT_SCHEMA)) throw new FutureSchema()
}
export function decodeCache(raw: unknown): CacheRecord<SaveState,Command,WireSaveState> & {notice?:string} {
  checkFuture(raw)
  const states=raw as {initial?:unknown;snapshot?:{state?:unknown};attempt?:{payload?:{state?:unknown}}}
  checkFutureEvents(states?.initial)
  checkFutureEvents(states?.snapshot?.state)
  checkFutureCabins(states?.initial)
  checkFutureCabins(states?.snapshot?.state)
  checkFutureEvents(states?.attempt?.payload?.state)
  checkFutureCabins(states?.attempt?.payload?.state)
  const record = cacheSchema.parse(raw)
  if (record.snapshot.state === null ? record.snapshot.version !== 0 || record.snapshot.schemaVersion !== null
    : record.snapshot.version === 0 || record.snapshot.schemaVersion === null) throw new Error('Invalid cached snapshot')
  if (record.attempt && (record.attempt.count > record.pendingCommands.length || record.attempt.payload.expected_version !== record.snapshot.version || record.attempt.payload.schema_version !== record.attempt.payload.state.schemaVersion)) throw new Error('Invalid cached attempt')
  const parsed=record.pendingCommands.map(value=>pendingSchema.safeParse(value))
  const pendingCommands=parsed.flatMap(value=>value.success?[value.data]:[])
  // Only the local prefix length changes when obsolete commands are removed.
  // The uncertain wire payload/key/eventAt must be retried byte-for-byte.
  const attempt=structuredClone((raw as {attempt:CacheRecord<SaveState,Command,WireSaveState>['attempt']}).attempt)
  if(attempt)attempt.count=parsed.slice(0,attempt.count).filter(value=>value.success).length
  return {...record,...(pendingCommands.length!==parsed.length?{notice:outdatedNotice}:{}),pendingCommands,attempt,initial:decodeState(record.initial,record.initial.schemaVersion),snapshot:{...record.snapshot,
    schemaVersion:record.snapshot.state?CURRENT_SCHEMA:null,
    state:record.snapshot.state?decodeState(record.snapshot.state,record.snapshot.schemaVersion!):null}}
}
