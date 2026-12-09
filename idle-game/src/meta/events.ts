// Initialize calendar data before the bridge's default economyConfig.
export { seasonCalendar } from '../../../idle-game-events/src/season-calendar'
import { seasonGameDay as moduleSeasonGameDay,activeSeason as moduleActiveSeason,adventAvailability as moduleAdventAvailability,claimAdvent as moduleClaimAdvent } from '../../../idle-game-events/src/seasons'
import { planFactionChest,type FactionChestCommand } from '../../../idle-game-events/src/faction-chests'
import { treeBreakdown as moduleTreeBreakdown,treeAvailable as moduleTreeAvailable,lightTree as moduleLightTree,type EventsState,type TreeDayFacts } from '../../../idle-game-events/src/tree'
import type { GameDay } from '../core'
import { economyConfig,zeroAmounts,type EconomyConfig } from './economy/config'
import type { SaveState,FeedDay } from './state'
import { grantItems } from './items'
import { isSummonOnly } from './beyond'
import { grant,heroDefinition } from './heroes'
import { validFeed } from './shtab'
import { feedRewardFacts } from './feed-rewards'

export { isoWeek } from '../../../idle-game-events/src/seasons'
export type { SeasonId } from '../../../idle-game-events/src/seasons'
export type { SeasonsConfig,TreeDayFacts } from '../../../idle-game-events/src/contracts'
export { factionChestSchedule,factionChestWindow,factionNames } from '../../../idle-game-events/src/faction-chests'
export type { FactionChestEvent,FactionChestCommand } from '../../../idle-game-events/src/faction-chests'
export { initialEvents,cloneEvents,validateEvents,upgradeEvents,eventsMigrations,EVENTS_VERSION,treeLevels,treeAccruing,treeYear,treeFor,treeStar } from '../../../idle-game-events/src/tree'
export type { EventsState,TreeYear,EventsData } from '../../../idle-game-events/src/tree'

export function seasonGameDay(ms:number,config:EconomyConfig=economyConfig){return moduleSeasonGameDay(ms,config)}
export function activeSeason(day:GameDay|null|undefined,config:EconomyConfig=economyConfig){return moduleActiveSeason(day,config)}
export function adventAvailability(state:Pick<SaveState,'adventClaimed'>,day:number,today:GameDay,config:EconomyConfig=economyConfig){return moduleAdventAvailability(state.adventClaimed,day,today,config.seasons)}
export function claimAdvent(state:SaveState,day:number,today:GameDay,config:EconomyConfig){
 const gift=moduleClaimAdvent(state.adventClaimed,day,today,config.seasons)
 if(!gift)return false
 if(!grantItems(state,[{itemId:'gift',count:1,rewards:{resources:{...zeroAmounts(),crystals:gift.crystals},items:{...gift.items},equipment:[]}}],config))return false
 const claimed=state.adventClaimed[gift.year]??=[]
 claimed.push(gift.day)
 return true
}
export function applyFactionChest(draft:SaveState,command:FactionChestCommand,day:GameDay,config:EconomyConfig):'INVALID_COMMAND'|'INSUFFICIENT_RESOURCES'|undefined {
 const purchase=planFactionChest({chest:draft.factionChest,crystals:draft.balances.crystals,prices:config.factionChest.prices,heroes:config.heroes.catalog.filter(h=>!isSummonOnly(h.id))},command,day)
 if(typeof purchase==='string')return purchase
 const definition=heroDefinition(purchase.heroId,config);if(!definition)return 'INVALID_COMMAND'
 const result=grant(draft,definition,config);if(!result.ok)return 'INVALID_COMMAND'
 draft.balances.crystals-=purchase.price
 draft.factionChest=purchase.chest
 draft.lastSummon=[{id:purchase.heroId,kind:result.value}]
}

export interface TreeFacts {serverDay:string|null;today:FeedDay|null;yesterday:FeedDay|null}
export function treeDayFacts(feed:FeedDay|null):TreeDayFacts|null {
 if(!feed||!validFeed(feed))return null
 const {bedtime,idealSleep,mainTask,barbell,habitsRatio}=feedRewardFacts(feed)
 return {day:feed.day,bedtime,idealSleep,mainTask,barbell,habitsRatio,pushups:feed.pushups??0,squats:feed.squats??0}
}
function treeFacts(facts:TreeFacts,day:string){
 // Validate the first matching feed, preserving the original duplicate-day rejection.
 const selected=[facts.today,facts.yesterday].find(feed=>feed?.day===day),prepared=treeDayFacts(selected??null)
 return {serverDay:facts.serverDay,today:selected===facts.today?prepared:null,yesterday:selected===facts.yesterday?prepared:null}
}
export function treeBreakdown(feed:FeedDay){const facts=treeDayFacts(feed);return facts?moduleTreeBreakdown(facts):null}
export function treeAvailable(state:EventsState,day:string,facts:TreeFacts){return moduleTreeAvailable(state,day,treeFacts(facts,day))}
export function lightTree(state:EventsState,day:string,facts:TreeFacts){return moduleLightTree(state,day,treeFacts(facts,day))}
