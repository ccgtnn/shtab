import type { HeroStats } from './heroes'
import type { Position, Winner } from './battle'
export interface CampaignProgress { chapter:number; stage:number }
export interface CampaignUnit {
  id:string; heroId:string; position:Position; stats:HeroStats; stars:number; level:number
  bossId?:string; bossName?:string; ultimateHeroId?:string; scale:number
}
export interface CampaignBattleReceipt {
  chapter:number; stage:number; seed:number; teamA:CampaignUnit[]; teamB:CampaignUnit[];
  winner:Winner; durationMs:number; firstClear:boolean; freeSummons:number
  reward:{credits:number;heroXp:number;essence:number;crystals:number}
}
