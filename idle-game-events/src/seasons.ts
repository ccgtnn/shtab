import { DAY_MS,dayOrdinal,dayFromOrdinal,type GameDay,type Faction } from '../../idle-game/src/core'
import type { SeasonsConfig,AdventConfig,AdventClaimed,NewYearWindow,WeeklySeasonId } from './contracts'
export type SeasonId=WeeklySeasonId|'new-year'|'none'
const mod=(value:number,divisor:number)=>((value%divisor)+divisor)%divisor
export function seasonGameDay(ms:number,config:SeasonsConfig):GameDay {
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
function seasonWindow(day:GameDay|null|undefined,c:NewYearWindow){
 const valid=Boolean(day&&Number.isFinite(dayOrdinal(day)))
 const month=Number(day?.slice(5,7)),date=Number(day?.slice(8,10)),year=Number(day?.slice(0,4))
 const winter=valid&&(month===c.startMonth&&date>=c.startDay||month===c.endMonth&&date<=c.endDay)
 return {valid,winter,holidays:winter&&month===c.endMonth,eventYear:winter?(month===12?year:year-1):null}
}
export function activeSeason(day:GameDay|null|undefined,config:SeasonsConfig){
 const c=config.seasons,{valid,winter,holidays,eventYear}=seasonWindow(day,c.newYear)
 const id:SeasonId=winter?'new-year':valid?c.weekOrder[isoWeek(day!)%c.weekOrder.length]!:'none'
 const faction: Faction|null=id==='aurora'||id==='abyss'||id==='forge'||id==='nebula'?id:null
 return {id,faction,eventYear,
  statMultiplier:faction?1+c.factionStats:1,ssrWeight:faction?c.ssrWeight:1,
  normalDropMultiplier:id==='treasure'?c.treasureDrop:1,afkDropMultiplier:id==='treasure'?c.treasureAfk:1,
  towerMultiplier:holidays?c.holidayTower:id==='rift'?c.riftReward:1,
  neuroCapBonus:id==='mind'?c.mindCap:0,trainingMultiplier:id==='mind'?c.mindReward:1,
  afkMultiplier:holidays?c.holidayAfk:1,dailyCrystals:holidays?c.holidayLogin:config.dailyLogin.crystals,
  sleepChestMultiplier:winter?c.sleepPoints:1}
}
export function adventAvailability(adventClaimed:AdventClaimed,day:number,today:GameDay,config:AdventConfig){
 const season=seasonWindow(today,config.newYear)
 if(season.eventYear===null||!Number.isInteger(day)||day<1||day>config.advent.length)return 'expired' as const
 if(adventClaimed[String(season.eventYear)]?.includes(day))return 'claimed' as const
 const released=today.slice(5,7)==='01'?config.advent.length:Number(today.slice(8,10))-config.newYear.startDay+1
 return day<=released?'available' as const:'future' as const
}
export function claimAdvent(adventClaimed:AdventClaimed,day:number,today:GameDay,config:AdventConfig){
 if(adventAvailability(adventClaimed,day,today,config)!=='available')return null
 const year=String(seasonWindow(today,config.newYear).eventYear),gift=config.advent[day-1]!
 return {year,day,crystals:gift.crystals,items:{...gift.items}}
}
