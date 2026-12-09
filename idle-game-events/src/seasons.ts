import { DAY_MS,dayOrdinal,dayFromOrdinal,type GameDay,type Faction } from '../../idle-game/src/core'
import { economyConfig,zeroAmounts,type EconomyConfig } from '../../idle-game/src/meta/economy/config'
import { grantItems } from '../../idle-game/src/meta/items'
import type { SaveState } from '../../idle-game/src/meta/state'
export type SeasonId=typeof economyConfig.seasons.weekOrder[number]|'new-year'|'none'
const mod=(value:number,divisor:number)=>((value%divisor)+divisor)%divisor
export function seasonGameDay(ms:number,config:EconomyConfig=economyConfig):GameDay {
 return dayFromOrdinal(Math.floor((ms+(config.training.utcOffsetHours-4)*3600000)/DAY_MS))
}
export function isoWeek(day:GameDay){
 const ordinal=dayOrdinal(day)
 if(!Number.isFinite(ordinal))return NaN
 const thursday=ordinal+3-mod(ordinal+3,7)
 const year=dayFromOrdinal(thursday).slice(0,4)
 const jan4=dayOrdinal(year+'-01-04')
 return Math.floor((ordinal-(jan4-mod(jan4+3,7)))/7)+1
}
export function activeSeason(day:GameDay|null|undefined,config:EconomyConfig=economyConfig){
 const c=config.seasons,valid=Boolean(day&&Number.isFinite(dayOrdinal(day)))
 const month=Number(day?.slice(5,7)),date=Number(day?.slice(8,10)),year=Number(day?.slice(0,4))
 const winter=valid&&(month===c.newYear.startMonth&&date>=c.newYear.startDay||month===c.newYear.endMonth&&date<=c.newYear.endDay)
 const holidays=winter&&month===c.newYear.endMonth
 const id:SeasonId=winter?'new-year':valid?c.weekOrder[isoWeek(day!)%c.weekOrder.length]!:'none'
 const faction: Faction|null=id==='aurora'||id==='abyss'||id==='forge'||id==='nebula'?id:null
 return {id,faction,eventYear:winter?(month===12?year:year-1):null,
  statMultiplier:faction?1+c.factionStats:1,ssrWeight:faction?c.ssrWeight:1,
  normalDropMultiplier:id==='treasure'?c.treasureDrop:1,afkDropMultiplier:id==='treasure'?c.treasureAfk:1,
  towerMultiplier:holidays?c.holidayTower:id==='rift'?c.riftReward:1,
  neuroCapBonus:id==='mind'?c.mindCap:0,trainingMultiplier:id==='mind'?c.mindReward:1,
  afkMultiplier:holidays?c.holidayAfk:1,dailyCrystals:holidays?c.holidayLogin:config.dailyLogin.crystals,
  sleepChestMultiplier:winter?c.sleepPoints:1}
}
export function adventAvailability(state:Pick<SaveState,'adventClaimed'>,day:number,today:GameDay,config:EconomyConfig=economyConfig){
 const season=activeSeason(today,config)
 if(season.eventYear===null||!Number.isInteger(day)||day<1||day>config.seasons.advent.length)return 'expired' as const
 if(state.adventClaimed[String(season.eventYear)]?.includes(day))return 'claimed' as const
 const released=today.slice(5,7)==='01'?config.seasons.advent.length:Number(today.slice(8,10))-config.seasons.newYear.startDay+1
 return day<=released?'available' as const:'future' as const
}
export function claimAdvent(state:SaveState,day:number,today:GameDay,config:EconomyConfig){
 if(adventAvailability(state,day,today,config)!=='available')return false
 const year=String(activeSeason(today,config).eventYear),gift=config.seasons.advent[day-1]!
 if(!grantItems(state,[{itemId:'gift',count:1,rewards:{resources:{...zeroAmounts(),crystals:gift.crystals},items:{...gift.items},equipment:[]}}],config))return false
 const claimed=state.adventClaimed[year]??=[]
 claimed.push(day)
 return true
}
