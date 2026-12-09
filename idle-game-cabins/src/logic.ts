import { emptyTrustData,validateTrustData,validateTrustAction,applyTrust,migrateTrustV2,migrateTrustV3,migrateTrustV4 } from './trust'
export * from './trust'
export interface CabinsState { version: number; data: Record<string, unknown> }
export type CabinsAmounts = Record<'credits' | 'heroXp' | 'essence' | 'crystals', number>
export interface CabinsDayFacts {
 day: string
 sleep_logged: boolean
 bed_before_target: boolean
 wake_before_target?: boolean
 sleep_streak?: number
 sleep_week?: number
 pushups?:number
 squats?:number
 workout_done: boolean
 workout_is_pr: boolean
 habits_done: number
 habits_total: number
 habits_points_done: number
 habits_points_total: number
 main_task_done: boolean
}
export interface CabinsFacts {
 serverDay: string | null
 nowMs: number
 ownedHeroes: readonly string[]
 today: Readonly<CabinsDayFacts> | null
 yesterday: Readonly<CabinsDayFacts> | null
 balances: Readonly<CabinsAmounts>
}
export interface CabinsEffect { data: Record<string, unknown>; spend: CabinsAmounts; grant: CabinsAmounts }
export interface CabinsModule {
 version: number
 initialData(): Record<string, unknown>
 validate(data: unknown, version: number): boolean
 migrations: Readonly<Record<number, (data: Record<string, unknown>) => Record<string, unknown>>>
 validateAction(action: unknown): boolean
 apply(data: Record<string, unknown>, action: unknown, facts: CabinsFacts): CabinsEffect | null
}
export const CABINS_VERSION = 5
export const cabinsModule: CabinsModule = {
 version: CABINS_VERSION,
 initialData: emptyTrustData,
 validate: (data, version) => version === 5 ? validateTrustData(data) : version === 4 ? validateTrustData(data,4) : version === 3 ? validateTrustData(data,3) : version === 2 ? validateTrustData(data,2) : version === 1 && !!data && typeof data === 'object' && Object.getPrototypeOf(data) === Object.prototype && Object.keys(data).length === 0,
 migrations: {1:()=>({heroes:{},completed:[],requestAnchor:null}),2:migrateTrustV2,3:migrateTrustV3,4:migrateTrustV4},
 validateAction: validateTrustAction,
 apply: applyTrust,
}
export const initialCabins = (): CabinsState => ({version: cabinsModule.version, data: cabinsModule.initialData()})
// Save data and facts use the JSON wire format. Copying it also accepts Vue proxies.
function copyJson<T>(value: T): T {
 return JSON.parse(JSON.stringify(value)) as T
}
export const cloneCabins = (state: CabinsState): CabinsState => copyJson(state)
export function upgradeCabins(state: CabinsState, module: CabinsModule = cabinsModule): CabinsState {
 if (state.version > module.version) throw new Error('FUTURE_SCHEMA')
 if (!Number.isSafeInteger(state.version) || state.version < 1 || !module.validate(state.data, state.version)) throw new Error('INVALID_CABINS')
 let data = copyJson(state.data)
 for (let version = state.version; version < module.version; version++) {
  const migrate = module.migrations[version]
  if (!migrate) throw new Error('MISSING_CABINS_MIGRATION')
  data = migrate(data)
  if (!module.validate(data, version + 1)) throw new Error('INVALID_CABINS')
 }
 return {version: module.version, data}
}
export function applyCabins(state: CabinsState, action: unknown, facts: CabinsFacts, module: CabinsModule = cabinsModule): {state: CabinsState; balances: CabinsAmounts; grant: CabinsAmounts} | null {
 if (!module.validateAction(action)) return null
 const current = upgradeCabins(state, module)
 const effect = module.apply(current.data, action, copyJson(facts))
 if (!effect || !module.validate(effect.data, module.version)) return null
 const balances = {...facts.balances}
 for (const key of ['credits', 'heroXp', 'essence', 'crystals'] as const) {
  const spend = effect.spend[key], grant = effect.grant[key]
  if (!Number.isSafeInteger(spend) || spend < 0 || !Number.isSafeInteger(grant) || grant < 0 || balances[key] < spend) return null
  balances[key] = balances[key] - spend + grant
  if (!Number.isSafeInteger(balances[key])) return null
 }
 return {state: {version: module.version, data: copyJson(effect.data)}, balances, grant: effect.grant}
}
export type EveningPhase = 'day' | 'evening' | 'sleep'
export interface CabinHero { id: string; name: string; faction: string; rarity: 'SSR' | 'SR' | 'R'; owned: boolean }
export function phraseIndex(day: string, count: number, salt = '') {
 let hash = 2166136261
 for (const char of day + salt) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0
 return count > 0 ? hash % count : 0
}

export * from './newyear'

export * from './arcs'

export { battleBark,createBattleBarkSession } from './battle-barks'
export type { BattleBark,BattleBarkPicker } from './battle-barks'

export { layeredCabinFactions,cabinBackgroundFor,figureFor } from './room-art'
