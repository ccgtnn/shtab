import { z } from 'zod'
export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const uint = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
export const ratio = z.number().min(0).max(1)
const feedDayBase = z.object({
  day: daySchema, task_weight_done:uint.optional(), pushups:uint.optional(), squats:uint.optional(), sleep_streak:uint.optional(), sleep_week:uint.max(7).optional(), sleep_logged: z.boolean(), bed_before_target: z.boolean(), wake_before_target:z.boolean().optional(),
  workout_done: z.boolean(), workout_is_pr: z.boolean(), habits_done: uint, habits_total: uint, main_task_done: z.boolean(),
})
export const feedDaySchema = feedDayBase.extend({habits_points_done:uint,habits_points_total:uint})
  .refine(d=>d.habits_done<=d.habits_total&&d.habits_points_done<=d.habits_points_total)
// Cache only: legacy commands survive decoding, but cannot earn without fresh weights.
export const cachedFeedDaySchema=z.union([feedDaySchema,feedDayBase.extend({habits_points_done:z.never().optional(),habits_points_total:z.never().optional()}).refine(d=>d.habits_done<=d.habits_total)])
export const feedSchema = z.object({ settings:z.object({target_bedtime:z.string(),target_wake:z.string()}).optional(), server_now_ms: uint, today: feedDaySchema, yesterday: feedDaySchema })
export type GameFeed = z.infer<typeof feedSchema>
export const claimedSchema = z.object({ key: z.string(), ratio: ratio.nullish() })
export const claimSchema = z.object({ key: z.string(), day: daySchema, ratio: ratio.optional() })
export const sessionSchema = z.object({ id: z.string().uuid(), day: daySchema, game: z.string(), rank: z.number().int().min(1).max(5).nullish(), difficulty: z.number().int().min(1).max(100), q: ratio, duration_ms: uint.positive().max(2147483647) })
export type ClaimedRecord = z.infer<typeof claimedSchema>
export type ClaimRecord = z.infer<typeof claimSchema>
export type SessionRecord = z.infer<typeof sessionSchema>
export interface ServerSnapshot<T> { version: number; schemaVersion: number | null; state: T | null; claims: ClaimedRecord[] }
export const afkStatusSchema=z.object({afk_settled_at_ms:uint,afk_full_at_ms:uint}).strict().refine(s=>s.afk_full_at_ms>=s.afk_settled_at_ms)
export type AfkStatus=z.infer<typeof afkStatusSchema>
export interface CommitPayload<T> { sleep_rules_version?:2; status?:AfkStatus; expected_version: number; schema_version: number; state: T; claims: ClaimRecord[]; sessions: SessionRecord[] }
export interface Attempt<T> { key: string; eventAt: string; count: number; payload: CommitPayload<T> }
export interface Pending<C> { command: C; nowMs: number; currentDay?: string }
export interface CacheRecord<T,C,W=T> { snapshot: ServerSnapshot<T>; initial: T; pendingCommands: Pending<C>[]; attempt: Attempt<W> | null }
export interface FeedAdapter { load(): Promise<GameFeed> }
export interface SaveAdapter<T,W=T> { load(): Promise<ServerSnapshot<T>>; write(payload: CommitPayload<W>, key: string, eventAt: string): Promise<number> }
export interface LocalCache<T,C,W=T> { load(): CacheRecord<T,C,W> | null; save(record: CacheRecord<T,C,W>): void }
export class VersionConflict extends Error { constructor() { super('VersionConflict') } }
export class ClaimRejected extends Error { constructor() { super('ClaimRejected') } }
export class Offline extends Error { constructor() { super('Offline') } }
export class SessionChanged extends Error { constructor() { super('SessionChanged') } }
export class FutureSchema extends Error { constructor() { super('FUTURE_SCHEMA') } }

export const profileSchema = z.object({
  today:daySchema,
  days:z.array(z.object({day:daySchema,game:z.string(),sessions:uint.positive(),best_level:uint.min(1).max(500),avg_q:ratio})),
  totals:z.array(z.object({game:z.string(),total_sessions:uint.positive(),recent_avg_q:ratio})),
  active_days:z.array(daySchema),
})
export type GameProfile = z.infer<typeof profileSchema>
