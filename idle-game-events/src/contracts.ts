import type { Faction } from '../../idle-game/src/core'
export interface NewYearWindow {startMonth:number;startDay:number;endMonth:number;endDay:number}
export type WeeklySeasonId=Exclude<Faction,'beyond'>|'treasure'|'rift'|'mind'
export interface AdventGift {crystals:number;items:Record<string,number>}
export interface AdventConfig {newYear:NewYearWindow;advent:readonly AdventGift[]}
export type AdventClaimed=Record<string,number[]>
export interface SeasonsConfig {
 training:{utcOffsetHours:number}
 dailyLogin:{crystals:number}
 seasons:AdventConfig & {
  weekOrder:readonly WeeklySeasonId[]
  factionStats:number;ssrWeight:number;treasureDrop:number;treasureAfk:number
  holidayTower:number;riftReward:number;mindCap:number;mindReward:number
  holidayAfk:number;holidayLogin:number;sleepPoints:number
 }
}
export interface TreeDayFacts {
 day:string;bedtime:boolean;idealSleep:boolean;mainTask:boolean;barbell:boolean
 habitsRatio:number;pushups:number;squats:number
}
export interface FactionChestState {eventId:string|null;bought:number;rng:number}
export interface FactionChestFacts {
 chest:FactionChestState;crystals:number;prices:readonly number[]
 heroes:readonly {id:string;rarity:string;faction:Faction}[]
}
