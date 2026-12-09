import { isSummonOnly,cabinHeroIds } from './beyond'
export { cabinsErrorMessage } from '../../../idle-game-cabins/src/logic'
import { recordRewardLog,receivedItems,rewardSource,type RewardPart } from './reward-log'
import { currencies } from './economy/config'
import { applyCabins,cabinsRejection,type CabinsRejection } from '../../../idle-game-cabins/src/logic'
import { applySafeAction,isSafeCommand,type SafeCommand } from './safe'
import { applyFactionChest,type FactionChestCommand } from './events'
import { dayOrdinal, ok, err, type GameDay, type Result } from '../core'
import { cloneState, compartmentIds, type SaveState, type CompartmentId, type FeedDay, type LegacyFeedDay, type Claimed, type Claim } from './state'
import { economyConfig, zeroAmounts, type Amounts, type EconomyConfig } from './economy/config'
import { allReward, creditReward } from './economy/rewards'
import { beginTraining,recordTrainingRound,type TrainingRound,type GameSession,type TrainingStart,type TrainingRecord } from './training'
import { shtabReward, validFeed } from './shtab'
import { baseAfkRate, observeClock, settleAfk, upgradeCost } from './ship'
import { pruneClaimHistory } from './claim-history'

import { recordPractice, validPractice, type PracticeRound } from './practice'

import { applyHeroAction, grant, heroDefinition, type HeroAction, type HeroError } from './heroes'

import { applySummonAction, type SummonAction, type SummonError } from './summon'

import { resetNeurosync } from './neurosync'
import { applyCampaignAction,type CampaignAction } from './campaign'

import { applyEquipmentAction,campaignEquipment,collectEquipment,type EquipmentAction } from './equipment'

import { applyResonanceAction,type ResonanceAction } from './resonance'

import { lightTree,type TreeFacts,activeSeason,claimAdvent,seasonGameDay } from './events'
import { grantItems,applyItemAction,applyOpenGifts,type ItemAction } from './items'
import { applyTowerBattle } from './tower'
import type { TowerMatch3Move } from './tower-match3'
import { applySandboxAction, type SandboxAction } from './sandbox'
import { applyBonusBoard,type BonusBoardCommand } from './bonus-board'
export type Command =
  | {type:'tree-light';day:string}
  | {type:'cabins';action:unknown}
  | SafeCommand
  | FactionChestCommand
  | BonusBoardCommand
  | {type:'claim-advent';day:number}
  | ItemAction
  | SandboxAction
  | {type:'tower-battle';floor:number;moves?:TowerMatch3Move[]}
  | ResonanceAction
  | EquipmentAction
  | {type:'daily-login'}
  | {type:'claim-chest';heroId:string}
  | CampaignAction
  | SummonAction
  | HeroAction
  | TrainingStart | TrainingRecord
  | { type: 'RECORD_PRACTICE'; day: GameDay; game: string; round: PracticeRound }
  | { type: 'COMPLETE_TRAINING'; day: GameDay; rounds: TrainingRound[]; serverToday?: GameDay }
  | { type: 'CLAIM_SHTAB_DAY'; day: GameDay; feedDay: FeedDay | LegacyFeedDay; claimed: Claimed[]; serverToday: GameDay }
  | { type: 'COLLECT_AFK' }
  | { type: 'UPGRADE_COMPARTMENT'; id: CompartmentId }
export function commandNeedsFeed(command:Command):boolean {
  return command.type==='cabins'||command.type==='tree-light'
}
export type CommandError = CabinsRejection | SummonError | HeroError | 'INVALID_DAY' | 'INVALID_COMMAND' | 'INVALID_TIME' | 'INSUFFICIENT_RESOURCES' | 'MAX_LEVEL'
export interface CommandResult { noOp:boolean; state: SaveState; claims: Claim[]; sessions: GameSession[]; reward: Amounts }
export function applyCommand(state: SaveState, cmd: Command, nowMs: number, config: EconomyConfig = economyConfig, currentDay?: GameDay, allowDevHeroGrant = false, neurosyncDay?:GameDay, feedFacts?:TreeFacts): Result<CommandResult, CommandError> {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) return err('INVALID_TIME')
  // Legacy uncommitted batch commands cannot establish a start zone. In-flight
  // wire requests remain unchanged in the cache and can still be acknowledged.
  if (cmd.type === 'COMPLETE_TRAINING') return err('INVALID_COMMAND')
  if (cmd.type === 'CLAIM_SHTAB_DAY') {
    const delta = dayOrdinal(cmd.serverToday) - dayOrdinal(cmd.day)
    if ((delta !== 0 && delta !== 1) || cmd.day !== cmd.feedDay.day) return err('INVALID_DAY')
    if (!validFeed(cmd.feedDay) || cmd.claimed.some(c => c.ratio != null && (!Number.isFinite(c.ratio) || c.ratio < 0 || c.ratio > 1))) return err('INVALID_COMMAND')
  }
  if (cmd.type === 'UPGRADE_COMPARTMENT' && !compartmentIds.includes(cmd.id)) return err('INVALID_COMMAND')
  const today=isSafeCommand(cmd)&&cmd.feed?cmd.feed.today.day:currentDay??(cmd.type==='CLAIM_SHTAB_DAY'||cmd.type==='TRAINING_ROUND'?cmd.serverToday:cmd.type==='START_TRAINING'?cmd.day:undefined)??seasonGameDay(nowMs,config)
  const bonusDay=isSafeCommand(cmd)&&cmd.feed?cmd.feed.today.day:neurosyncDay??today
  const noOp=()=>{
    const draft=cloneState(state);pruneClaimHistory(draft,today)
    return ok({noOp:true,state:draft,claims:[],sessions:[],reward:zeroAmounts()})
  }
  if (cmd.type === 'RECORD_PRACTICE') {
    if (!Number.isFinite(dayOrdinal(cmd.day))) return err('INVALID_DAY')
    if (!validPractice(cmd.game,cmd.round)) return err('INVALID_COMMAND')
    if (cmd.round.interrupted) return noOp()
  }
  const draft = cloneState(state)
  // Cabin timestamps are server-corrected; they must not move the local AFK
  // clock forward/backward when commands from both clock domains are interleaved.
  if(cmd.type!=='cabins')observeClock(draft, nowMs, config)
  resetNeurosync(draft,bonusDay)
  let reward = zeroAmounts(), claims: Claim[] = [], sessions: GameSession[] = []
  let rewardParts:RewardPart[]=[]
  const finish=(credited:Amounts)=>{
    if(cmd.type!=='safe-withdraw'&&cmd.type!=='hero-reset'){
      const source=rewardSource(cmd.type)
      const parts=rewardParts.length?rewardParts:[{source,amounts:credited}]
      recordRewardLog(draft,bonusDay,nowMs,parts,credited,receivedItems(state,draft))
    }
    if(cmd.type!=='cabins')pruneClaimHistory(draft,today)
    return ok({noOp:cmd.type==='CLAIM_SHTAB_DAY'&&!claims.length,state:draft,claims,sessions,reward})
  }
  switch (cmd.type) {
    case 'tree-light': {
      if(!feedFacts)return err('INVALID_COMMAND')
      const result=lightTree(state.events,cmd.day,feedFacts)
      if(!result)return err('INVALID_COMMAND')
      if(!grantItems(draft,Object.entries(result.items).map(([itemId,count])=>({itemId,count})),config))return err('INVALID_COMMAND')
      draft.events=result.state;reward.crystals=result.crystals
      rewardParts=[{source:'new-year-tree',factDay:cmd.day,amounts:reward}]
      break
    }
    case 'cabins': {
      const facts={serverDay:null,today:null,yesterday:null,...feedFacts,nowMs,ownedHeroes:cabinHeroIds(Object.keys(state.heroes)),balances:state.balances}
      const result=applyCabins(state.cabins,cmd.action,facts)
      if(!result)return err(cabinsRejection(state.cabins,cmd.action,facts))
      draft.cabins=result.state;draft.balances=result.balances
      reward=result.grant
      return finish(result.grant)
    }
    case 'safe-upgrade':case 'safe-settle':case 'safe-deposit':case 'safe-withdraw':case 'safe-collect': {
      const error=applySafeAction(draft,cmd,config)
      if(error==='NO_OP')return ok({noOp:true,state,claims:[],sessions:[],reward:zeroAmounts()})
      if(error)return err(error)
      break
    }
    case 'faction-chest-buy': {
      const error=applyFactionChest(draft,cmd,bonusDay,config);if(error)return err(error)
      break
    }
    case 'RECORD_PRACTICE':
      sessions = recordPractice(draft,cmd.day,cmd.game,cmd.round)
      break
    case 'START_TRAINING':
      if(!beginTraining(draft,cmd,config))return err('INVALID_COMMAND')
      break
    case 'TRAINING_ROUND': {
      const result=recordTrainingRound(draft,cmd,cmd.serverToday??seasonGameDay(nowMs,config),config,bonusDay)
      if(!result)return err('INVALID_COMMAND')
      if(cmd.round.interrupted)return noOp()
      reward=result.reward;claims=result.claims;sessions=result.sessions
      break
    }
    case 'CLAIM_SHTAB_DAY': {
      if (!validFeed(cmd.feedDay)) return err('INVALID_COMMAND')
      const result = shtabReward(draft, cmd.feedDay, cmd.claimed, config)
      reward = result.reward; claims = result.claims; rewardParts=result.parts
      break
    }
    case 'sandbox-chapter': case 'sandbox-level': case 'sandbox-resources': case 'sandbox-equipment':
      if(!allowDevHeroGrant||!applySandboxAction(draft,cmd,config))return err('INVALID_COMMAND')
      break
    case 'claim-advent':
      if(!claimAdvent(draft,cmd.day,bonusDay,config))return err('INVALID_COMMAND')
      break
    case 'open-gifts': {
      const result=applyOpenGifts(draft,config,bonusDay)
      if(!result)return err('INVALID_COMMAND')
      reward=result;break
    }
    case 'open-item': {
      const result=applyItemAction(draft,cmd,config,bonusDay)
      if(!result)return err('INVALID_COMMAND')
      reward=result;break
    }
    case 'bonus-board': {
      const result=applyBonusBoard(draft,cmd,bonusDay,config,allowDevHeroGrant)
      if(!result)return err('INVALID_COMMAND')
      reward=result;break
    }
    case 'tower-battle': {
      const result=applyTowerBattle(draft,cmd.floor,config,bonusDay,cmd.moves)
      if(!result)return err('INVALID_COMMAND')
      reward=result;break
    }
    case 'daily-login':
      if(!Number.isFinite(dayOrdinal(bonusDay))||(draft.lastDailyLogin!==null&&dayOrdinal(bonusDay)<=dayOrdinal(draft.lastDailyLogin)))return err('INVALID_DAY')
      draft.lastDailyLogin=bonusDay;reward.crystals=activeSeason(bonusDay,config).dailyCrystals
      break
    case 'equip': case 'unequip': case 'upgrade-equipment': case 'refine-equipment': case 'dismantle': case 'equip-best-squad': case 'equip-best-hero': {
      const error=applyEquipmentAction(draft,cmd,config)
      if(error)return err(error)
      break
    }
    case 'resonance-upgrade': {
      const error=applyResonanceAction(draft,cmd,config)
      if(error)return err(error)
      break
    }
    case 'COLLECT_AFK':
      settleAfk(draft, nowMs, config,bonusDay)
      reward = allReward(draft, draft.afkBank, config)
      draft.equipment.lastDrops=[]
      collectEquipment(draft,config)
      draft.afkBank = 0; draft.afkStoredHours=0
      break
    case 'UPGRADE_COMPARTMENT': {
      const cost = upgradeCost(draft, cmd.id, config)
      if (!cost) return err('MAX_LEVEL')
      if (draft.balances.credits < cost.credits || draft.balances.essence < cost.essence) return err('INSUFFICIENT_RESOURCES')
      if (cmd.id === 'engines' || cmd.id === 'storage') settleAfk(draft, nowMs, config,bonusDay)
      draft.balances.credits -= cost.credits; draft.balances.essence -= cost.essence
      const oldRate=baseAfkRate(draft,config)
      draft.compartments[cmd.id]++
      if(cmd.id==='engines')draft.afkStoredHours*=oldRate/baseAfkRate(draft,config)
      break
    }
    case 'claim-chest': {
      const def=heroDefinition(cmd.heroId,config)
      if(!def||isSummonOnly(def.id)||def.rarity!=='SSR'||(draft.heroes[cmd.heroId]?.stars??0)>=config.heroes.rarityCap.SSR)return err('INVALID_COMMAND')
      if(draft.chest.points<config.chest.threshold)return err('INSUFFICIENT_RESOURCES')
      const result=grant(draft,def,config)
      if(!result.ok)return err(result.error)
      draft.chest.points-=config.chest.threshold
      draft.chest.history.push({kind:'open',day:today,heroId:cmd.heroId,points:config.chest.threshold})
      break
    }
    case 'hero-level-up':
    case 'hero-breakthrough':
    case 'hero-reset':
    case 'dev-grant-hero': {
      const error=applyHeroAction(draft,cmd,today,config,allowDevHeroGrant)
      if(error)return err(error)
      break
    }
    case 'squad-set':
    case 'battle-start':
    case 'battle-resolve': {
      const result=applyCampaignAction(draft,cmd,nowMs,config,bonusDay)
      if(!result)return err('INVALID_COMMAND')
      if(cmd.type!=='squad-set'){
        draft.equipment.lastDrops=[]
        if(draft.lastBattle?.firstClear)campaignEquipment(draft,cmd.chapter,cmd.stage,config,bonusDay)
        draft.equipment.battleDrops=draft.equipment.lastDrops.map(d=>({...d,item:{...d.item}}))
      }
      reward=result;break
    }
    case 'summon-free':
    case 'summon-1':
    case 'summon-10':
    case 'summon-starter':
    case 'wishlist-set':
    case 'shard-buy': {
      const error=applySummonAction(draft,cmd,config,bonusDay)
      if(error)return err(error)
      break
    }
    default: return err('INVALID_COMMAND')
  }
  const beforeCredit={...draft.balances}
  creditReward(draft, reward)
  if(cmd.type==='tree-light'&&currencies.some(currency=>!Number.isSafeInteger(draft.balances[currency])))return err('INVALID_COMMAND')
  const credited=zeroAmounts()
  for(const currency of currencies)credited[currency]=draft.balances[currency]-beforeCredit[currency]+Math.max(0,beforeCredit[currency]-state.balances[currency])
  return finish(credited)
}
