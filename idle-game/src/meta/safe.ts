import { dayOrdinal,dayFromOrdinal,type GameDay } from '../core'
import { economyConfig,type EconomyConfig } from './economy/config'
import type { SaveState,FeedDay } from './state'
export interface SafeState {missed:boolean;level:number;principal:number;rate:number;accrued:number;ready:number;weekStart:GameDay|null;lastDay:GameDay|null;lastNight:GameDay|null}
export type SafeNight=Pick<FeedDay,'day'|'sleep_logged'|'bed_before_target'|'wake_before_target'>
export interface SafeFeed {today:SafeNight;yesterday:SafeNight}
export type SafeCommand=(
 |{type:'safe-upgrade';levels:1|10;expectedLevel:number}
 |{type:'safe-settle'}|{type:'safe-deposit';amount:number;expectedPrincipal?:number}
 |{type:'safe-withdraw';expectedPrincipal?:number}|{type:'safe-collect';expectedReady?:number})&{feed?:SafeFeed}
export const initialSafe=():SafeState=>({missed:false,level:economyConfig.safe.startLevel,principal:0,rate:economyConfig.safe.startRate,accrued:0,ready:0,weekStart:null,lastDay:null,lastNight:null})
export const isSafeCommand=(c:{type:string}):c is SafeCommand=>c.type==='safe-upgrade'||c.type==='safe-settle'||c.type==='safe-deposit'||c.type==='safe-withdraw'||c.type==='safe-collect'
export const safeGoodNight=(n:SafeNight)=>n.sleep_logged&&n.bed_before_target&&n.wake_before_target===true
export const safeFeedSnapshot=(feed:SafeFeed):SafeFeed=>({today:{day:feed.today.day,sleep_logged:feed.today.sleep_logged,bed_before_target:feed.today.bed_before_target,wake_before_target:feed.today.wake_before_target},yesterday:{day:feed.yesterday.day,sleep_logged:feed.yesterday.sleep_logged,bed_before_target:feed.yesterday.bed_before_target,wake_before_target:feed.yesterday.wake_before_target}})
export function settleSafe(s:SafeState,feed:SafeFeed,config:EconomyConfig=economyConfig){
 const c=config.safe,today=dayOrdinal(feed.today.day)
 if(!Number.isFinite(today)||dayOrdinal(feed.yesterday.day)!==today-1||s.lastDay!==null&&today<dayOrdinal(s.lastDay))return false
 if(s.principal>0&&s.lastDay!==null&&s.weekStart!==null){
  let from=dayOrdinal(s.lastDay)+1
  while(from<=today){
   const boundary=dayOrdinal(s.weekStart)+c.weekDays,to=Math.min(today,boundary)
   if(boundary<from)return false
   s.accrued+=(to-from+1)*s.principal*s.rate
   if(to===boundary){s.ready+=Math.floor(s.accrued/c.unitsPerCrystal);s.accrued=0;s.weekStart=dayFromOrdinal(to)}
   from=to+1
  }
 }
 s.lastDay=feed.today.day
 if(s.lastNight===null)s.lastNight=feed.yesterday.day
 for(const [night,isToday] of [[feed.yesterday,false],[feed.today,true]] as const){
  if(night.day<=s.lastNight||isToday&&!safeGoodNight(night))continue
  const good=safeGoodNight(night),consecutive=s.lastNight===dayFromOrdinal(dayOrdinal(night.day)-1)
  if(good||consecutive&&s.missed)s.rate=Math.max(c.minRate,Math.min(c.maxRate,s.rate+(good?c.rateStep:-c.rateStep)))
  s.missed=!good
  s.lastNight=night.day
 }
 return true
}
export const sameSafe=(a:SafeState,b:SafeState)=>a.missed===b.missed&&a.level===b.level&&a.principal===b.principal&&a.rate===b.rate&&a.accrued===b.accrued&&a.ready===b.ready&&a.weekStart===b.weekStart&&a.lastDay===b.lastDay&&a.lastNight===b.lastNight
export function safeNeedsSettle(s:SafeState,feed:SafeFeed){const next={...s};return settleSafe(next,feed)&&!sameSafe(s,next)}
export function applySafeAction(draft:SaveState,command:SafeCommand,config:EconomyConfig):'INVALID_DAY'|'INVALID_COMMAND'|'INSUFFICIENT_RESOURCES'|'NO_OP'|'MAX_LEVEL'|undefined {
 const s=draft.safe,old={...s},feed=command.feed
 if(!feed||!settleSafe(s,feed,config))return 'INVALID_DAY'
 switch(command.type){
  case 'safe-settle':if(sameSafe(old,s))return 'NO_OP';return
  case 'safe-upgrade': {
   if((command.levels!==1&&command.levels!==10)||command.expectedLevel!==s.level)return 'INVALID_COMMAND'
   const cost=safeUpgradeCost(s.level,command.levels,config)
   if(!cost)return 'MAX_LEVEL'
   if(draft.balances.credits<cost.credits||draft.balances.essence<cost.essence)return 'INSUFFICIENT_RESOURCES'
   draft.balances.credits-=cost.credits;draft.balances.essence-=cost.essence;s.level+=cost.levels;return
  }
  case 'safe-deposit':
   if(!Number.isSafeInteger(command.amount)||command.amount<1||s.principal+command.amount>safeCapacity(s.level,config)||command.expectedPrincipal!==undefined&&command.expectedPrincipal!==s.principal)return 'INVALID_COMMAND'
   if(draft.balances.crystals<command.amount)return 'INSUFFICIENT_RESOURCES'
   if(s.principal===0){s.weekStart=feed.today.day;s.lastDay=feed.today.day}
   s.principal+=command.amount;draft.balances.crystals-=command.amount;return
  case 'safe-withdraw':
   if(s.principal===0||command.expectedPrincipal!==undefined&&command.expectedPrincipal!==s.principal)return 'INVALID_COMMAND'
   draft.balances.crystals+=s.principal;s.principal=0;s.accrued=0;s.weekStart=null;return
  case 'safe-collect':
   if(s.ready===0||command.expectedReady!==undefined&&command.expectedReady!==old.ready)return 'INVALID_COMMAND'
   draft.balances.crystals+=s.ready;s.ready=0;return
 }
}

export function safeSummary(s:SafeState,feed:SafeFeed|null,addition=0,config:EconomyConfig=economyConfig){
 return {accruedCrystals:Math.floor(s.accrued/config.safe.unitsPerCrystal),weekly:Math.floor((s.principal+addition)*s.rate/100),
  days:feed&&s.weekStart?Math.max(0,config.safe.weekDays-(dayOrdinal(feed.today.day)-dayOrdinal(s.weekStart))):null}
}

export const safeCapacity=(level:number,config:EconomyConfig=economyConfig)=>config.safe.basePrincipal+config.safe.principalPerLevel*level
/** Sum each rounded transition; batch purchases are all-or-nothing. */
export function safeUpgradeCost(level:number,levels:1|10=1,config:EconomyConfig=economyConfig){
 const c=config.safe
 if(!Number.isInteger(level)||level<c.startLevel||level>=c.maxLevel||(levels!==1&&levels!==10))return null
 const count=Math.min(levels,c.maxLevel-level)
 let credits=0,essence=0
 for(let from=level;from<level+count;from++){
  credits+=Math.ceil(c.upgradeCreditsBase*c.upgradeCreditsGrowth**from)
  if((from+1)%c.essenceEvery===0)essence+=c.essencePerLevel*(from+1)
 }
 return {levels:count,credits,essence}
}
