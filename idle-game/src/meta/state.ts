import { initialEvents,cloneEvents,type EventsState } from './events'
import { initialCabins,cloneCabins,type CabinsState } from '../../../idle-game-cabins/src/logic'
import { initialSafe,type SafeState } from './safe'
import type { BonusBoardReward } from './bonus-board'
import { createRngStates, next, type CampaignProgress, type CampaignBattleReceipt, type CampaignBattleReceiptV9, type CampaignBattleReceiptV8, type CampaignBattleReceiptV7, type HeroGrantOutcome, type RngStates, type GameDay, type HeroProgress, type Squad } from '../core'
import { initialInventory,cloneGift,type GiftRewards } from './items'
import { initialEquipment,type EquipmentState,type LegacyEquipmentState } from './equipment'
import { initialNeurosync,type NeurosyncState } from './neurosync'
import type { ActiveTraining } from './training-types'
import type { DifficultyBand } from '../engines'
import { economyConfig, zeroAmounts, type Amounts, type CurrencyA } from './economy/config'
export const compartmentIds = ['bridge', 'synchronizer', 'reactor', 'armory', 'cabins', 'storage', 'engines'] as const
export type CompartmentId = typeof compartmentIds[number]
export type StreakKind = 'barbell' | 'sleep' | 'bedtime' | 'habits'
export type Claim = { key: string; day: GameDay; ratio?: number }
export type Claimed = { key: string; ratio?: number | null }
export interface FeedDay {
  day: GameDay; pushups?: number; squats?: number; sleep_streak?: number; sleep_week?:number; sleep_logged: boolean; bed_before_target: boolean; wake_before_target?: boolean; workout_done: boolean
  workout_is_pr: boolean; habits_done: number; habits_total: number; habits_points_done: number; habits_points_total: number; main_task_done: boolean
}
// Old pending commands may lack weights; require a fresh feed before rewarding them.
export type LegacyFeedDay = Omit<FeedDay,'habits_points_done'|'habits_points_total'>
export interface BrainProgressV2 { difficulty: number; lastBand: DifficultyBand | null }
export interface BrainProgress extends BrainProgressV2 { rank: number; highStreak: number }
export type BrainState = Record<string, BrainProgress>
export const initialProgress = (): BrainProgress => ({rank:1,difficulty:10,lastBand:null,highStreak:0})
export const legacyInitialBrain = (): BrainState => ({stroop:initialProgress(),memory:initialProgress(),hiddenrule:initialProgress(),nback:initialProgress(),tower:initialProgress()})
export const initialBrain=():BrainState=>({...legacyInitialBrain(),navigator:initialProgress()})
export interface SaveStateV1 {
  schemaVersion: 1; configVersion: number
  balances: Amounts; pendingFractions: Amounts
  rng: RngStates; bag: CurrencyA[]
  compartments: Record<CompartmentId, number>
  // Bank is denominated in equivalent base reward hours per A currency.
  afkBank: number; afkLastSettledAtMs: number; lastSeenNowMs: number; clockRollback: boolean
  streaks: Record<StreakKind, GameDay[]>
  trainingCounts: Record<GameDay, number>
  localClaims: Record<string, number>
  habitSlots: Record<GameDay, CurrencyA>
  habitMultipliers: Record<GameDay, number>
  maxReachedChapter: number
  sessionSeed: number; sessionCounter: number
}
export interface SaveStateV2 extends Omit<SaveStateV1, 'schemaVersion'> { schemaVersion: 2; brain: Record<string, BrainProgressV2> }
export interface SaveStateV3 extends Omit<SaveStateV1, 'schemaVersion'> { schemaVersion: 3; brain: BrainState }
export interface SaveStateV4 extends Omit<SaveStateV3,'schemaVersion'> { schemaVersion:4; training:ActiveTraining|null; zoneCounts:Record<string,number> }
export interface SaveStateV5 extends Omit<SaveStateV4,'schemaVersion'> {
  schemaVersion:5; heroes:Record<string,HeroProgress>; squad:Squad; shards:number; lastHeroResetDay:GameDay|null
}
export const initialCrew = ():Pick<SaveState,'heroes'|'squad'|'shards'|'lastHeroResetDay'> => ({heroes:{},squad:[null,null,null,null,null],shards:0,lastHeroResetDay:null})
export interface SaveStateV6 extends Omit<SaveStateV5,'schemaVersion'> {
  schemaVersion:6; summonPity:number; wishlist:string[]; starterSummonUsed:boolean; summonRng:number; lastSummon:HeroGrantOutcome[]
}
// Mix a dedicated stream from the original session seed; old streams stay intact.
export const initialSummon = (seed:number):Pick<SaveState,'summonPity'|'wishlist'|'starterSummonUsed'|'summonRng'|'lastSummon'> => ({
  summonPity:0,wishlist:[],starterSummonUsed:false,summonRng:Math.floor(next((seed^0x9e3779b9)>>>0).value*4294967296),lastSummon:[]
})
export interface SaveStateV7 extends Omit<SaveStateV6,'schemaVersion'> {
  schemaVersion:7; campaign:CampaignProgress; campaignRng:number; freeSummons:number; lastBattle:CampaignBattleReceiptV7|null
}
export interface SaveStateV8 extends Omit<SaveStateV7,'schemaVersion'|'lastBattle'> {
  schemaVersion:8; neurosync:NeurosyncState; lastBattle:CampaignBattleReceiptV8|null
}
export interface SaveStateV9 extends Omit<SaveStateV8,'schemaVersion'|'lastBattle'> {
  schemaVersion:9; lastBattle:CampaignBattleReceiptV9|null
}
export interface SaveStateV10 extends Omit<SaveStateV9,'schemaVersion'|'lastBattle'> {
  schemaVersion:10; lastBattle:CampaignBattleReceipt|null
}
export type ChestKind = 'barbell'|'ideal_sleep'|'main_task'
export interface ChestState { points:number; log:Record<GameDay,ChestKind[]> }
export interface ChestOpening {kind:'open';day:GameDay;heroId:string;points:number}
export const initialChest=():ChestState=>({points:0,log:{}})
export interface SaveStateV11 extends Omit<SaveStateV10,'schemaVersion'> {
  schemaVersion:11; chest:ChestState
}
export interface SaveStateV12 extends Omit<SaveStateV11,'schemaVersion'> {
  schemaVersion:12; equipment:LegacyEquipmentState; lastDailyLogin:GameDay|null
}
export interface SaveStateV13 extends Omit<SaveStateV12,'schemaVersion'|'equipment'> {
  schemaVersion:13; equipment:EquipmentState
}
export interface SaveStateV14 extends Omit<SaveStateV13,'schemaVersion'> {
  schemaVersion:14; resonanceLevel:number|null
}
export interface SaveStateV15 extends Omit<SaveStateV14,'schemaVersion'|'chest'> {
 schemaVersion:15; chest:ChestState&{history:ChestOpening[]}
}
export interface SaveStateV16 extends Omit<SaveStateV15,'schemaVersion'> {
 schemaVersion:16; towerFloor:number; towerWinsToday:number; towerDay:GameDay|null
}
export interface SaveStateV17 extends Omit<SaveStateV16,'schemaVersion'> {
 schemaVersion:17; inventory:Record<string,number>; inventorySerial:number; inventoryGifts:Record<string,GiftRewards>
}
export interface SaveStateV18 extends Omit<SaveStateV17,'schemaVersion'> {
 schemaVersion:18; adventClaimed:Record<string,number[]>; afkStoredHours:number
}
export interface SaveStateV19 extends Omit<SaveStateV18,'schemaVersion'> { schemaVersion:19 }
export interface SaveStateV20 extends Omit<SaveStateV19,'schemaVersion'> {
 schemaVersion:20; towerConsolationsToday:number; bonusBoards:Record<string,BonusBoardReward>
}
export interface SaveStateV21 extends Omit<SaveStateV20,'schemaVersion'> {schemaVersion:21;factionChest:{eventId:string|null;bought:number;rng:number}}
export interface SaveStateV22 extends Omit<SaveStateV21,'schemaVersion'> {schemaVersion:22;safe:Omit<SafeState,'level'|'missed'>}
export interface SaveStateV23 extends Omit<SaveStateV22,'schemaVersion'|'safe'> {schemaVersion:23;safe:Omit<SafeState,'missed'>}
export interface SaveStateV24 extends Omit<SaveStateV23,'schemaVersion'|'safe'> {schemaVersion:24;safe:SafeState}
export interface SaveStateV25 extends Omit<SaveStateV24,'schemaVersion'> {schemaVersion:25;cabins:CabinsState}
export interface RewardLogItem { kind:'item'|'hero'|'equipment'; id:string; count:number }
export interface RewardLogEntry { day:GameDay; source:string; count:number; lastAtMs:number; amounts:Amounts; factDay?:GameDay; items:RewardLogItem[] }
export interface SaveStateV26 extends Omit<SaveStateV25,'schemaVersion'> {schemaVersion:26;rewardLog:RewardLogEntry[]}
export interface SaveStateV27 extends Omit<SaveStateV26,'schemaVersion'> {schemaVersion:27;events:EventsState}
export interface SaveState extends Omit<SaveStateV27,'schemaVersion'> {schemaVersion:28}
export const initialFactionChest=(summonRng:number):SaveState['factionChest']=>({eventId:null,bought:0,rng:next((summonRng^0xfac71021)>>>0).nextState})
export const initialTower = () => ({towerFloor:0,towerWinsToday:0,towerDay:null})
export const initialCampaign=(seed:number):Pick<SaveState,'campaign'|'campaignRng'|'freeSummons'|'lastBattle'>=>({
  campaign:{chapter:1,stage:1},campaignRng:Math.floor(next((seed^0x85ebca6b)>>>0).value*4294967296),freeSummons:0,lastBattle:null
})
export type WireSaveState = SaveStateV1 | SaveStateV2 | SaveStateV3 | SaveStateV4 | SaveStateV5 | SaveStateV6 | SaveStateV7 | SaveStateV8 | SaveStateV9 | SaveStateV10 | SaveStateV11 | SaveStateV12 | SaveStateV13 | SaveStateV14 | SaveStateV15 | SaveStateV16 | SaveStateV17 | SaveStateV18 | SaveStateV19 | SaveStateV20 | SaveStateV21 | SaveStateV22 | SaveStateV23 | SaveStateV24 | SaveStateV25 | SaveStateV26 | SaveStateV27 | SaveState
export function createInitialState(seed: number, nowMs: number): SaveState {
  return {
    schemaVersion: 28, events:initialEvents(), rewardLog:[], cabins:initialCabins(), safe:initialSafe(),factionChest:initialFactionChest(initialSummon(seed).summonRng),towerConsolationsToday:0,bonusBoards:{}, adventClaimed:{},afkStoredHours:0, ...initialInventory(), ...initialTower(), resonanceLevel:null,equipment:initialEquipment(seed),lastDailyLogin:null,chest:{...initialChest(),history:[]}, neurosync:initialNeurosync(), ...initialCrew(), ...initialSummon(seed), ...initialCampaign(seed), training:null, zoneCounts:{}, brain: initialBrain(), configVersion: economyConfig.configVersion,
    balances: zeroAmounts(), pendingFractions: zeroAmounts(), rng: createRngStates(seed), bag: [],
    compartments: { bridge: 1, synchronizer: 1, reactor: 1, armory: 1, cabins: 1, storage: 1, engines: 1 },
    afkBank: 0, afkLastSettledAtMs: nowMs, lastSeenNowMs: nowMs, clockRollback: false,
    streaks: { barbell: [], sleep: [], bedtime: [], habits: [] },
    trainingCounts: {}, localClaims: {}, habitSlots: {}, habitMultipliers: {},
    maxReachedChapter: 1, sessionSeed: seed >>> 0, sessionCounter: 0,
  }
}
export function cloneState(state: SaveState): SaveState {
  return {
    ...state, events:cloneEvents(state.events), rewardLog:state.rewardLog.map(entry=>({...entry,amounts:{...entry.amounts},items:entry.items.map(item=>({...item}))})), cabins:cloneCabins(state.cabins), safe:{...state.safe},factionChest:{...state.factionChest},bonusBoards:Object.fromEntries(Object.entries(state.bonusBoards).map(([key,reward])=>[key,{...reward}])), adventClaimed:Object.fromEntries(Object.entries(state.adventClaimed).map(([year,days])=>[year,[...days]])), inventory:{...state.inventory},inventoryGifts:Object.fromEntries(Object.entries(state.inventoryGifts).map(([id,gift])=>[id,cloneGift(gift)])), equipment:{...state.equipment,items:state.equipment.items.map(i=>({...i})),equipped:Object.fromEntries(Object.entries(state.equipment.equipped).map(([id,slots])=>[id,{...slots}])),lastDrops:state.equipment.lastDrops.map(d=>({...d,item:{...d.item}})),battleDrops:state.equipment.battleDrops.map(d=>({...d,item:{...d.item}}))}, chest:{history:state.chest.history.map(e=>({...e})),points:state.chest.points,log:Object.fromEntries(Object.entries(state.chest.log).map(([day,kinds])=>[day,[...kinds]]))}, neurosync:{...state.neurosync}, campaign:{...state.campaign}, lastBattle:state.lastBattle?{...state.lastBattle,reward:{...state.lastBattle.reward},...(state.lastBattle.energyInjections&&{energyInjections:state.lastBattle.energyInjections.map(i=>({...i}))}),...(state.lastBattle.boardEffects&&{boardEffects:state.lastBattle.boardEffects.map(effect=>({...effect}))}),...(state.lastBattle.boardReward&&{boardReward:{...state.lastBattle.boardReward}}),teamA:state.lastBattle.teamA.map(u=>({...u,stats:{...u.stats}})),teamB:state.lastBattle.teamB.map(u=>({...u,stats:{...u.stats}}))}:null, wishlist:[...state.wishlist], lastSummon:state.lastSummon.map(r=>({...r})), heroes:Object.fromEntries(Object.entries(state.heroes).map(([id,h])=>[id,{...h,breakthroughs:[...h.breakthroughs],invested:{...h.invested}}])), squad:[...state.squad], zoneCounts:{...state.zoneCounts}, training:state.training?{...state.training,games:[...state.training.games],rounds:state.training.rounds.map(r=>({...r})),reward:state.training.reward?{...state.training.reward}:null}:null, brain: Object.fromEntries(Object.entries(state.brain).map(([key,value])=>[key,{...value}])), balances: { ...state.balances }, pendingFractions: { ...state.pendingFractions },
    rng: { ...state.rng }, bag: [...state.bag], compartments: { ...state.compartments },
    streaks: { barbell: [...state.streaks.barbell], sleep: [...state.streaks.sleep], bedtime: [...state.streaks.bedtime], habits: [...state.streaks.habits] },
    trainingCounts: { ...state.trainingCounts }, localClaims: { ...state.localClaims },
    habitSlots: { ...state.habitSlots }, habitMultipliers: { ...state.habitMultipliers },
  }
}
