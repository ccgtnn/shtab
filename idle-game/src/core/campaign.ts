import type { HeroStats } from './heroes'
import type { Position, Winner, BoardEffect } from './battle'
export interface CampaignProgress { chapter:number; stage:number }
export interface CampaignUnit {
  id:string; heroId:string; position:Position; stats:HeroStats; stars:number; level:number
  reinforcements?:CampaignUnit[];
  bossId?:string; bossName?:string; ultimateHeroId?:string; scale:number; equipmentSpeedBonus?:number
}
export interface CampaignBattleReceiptV7 {
  chapter:number; stage:number; seed:number; teamA:CampaignUnit[]; teamB:CampaignUnit[];
  winner:Winner; durationMs:number; firstClear:boolean; freeSummons:number
  reward:{credits:number;heroXp:number;essence:number;crystals:number}
}

export interface CampaignBattleReceiptV8 extends CampaignBattleReceiptV7 { neuroSync:number }

export interface CampaignBattleReceiptV9 extends CampaignBattleReceiptV8 { attackMultiplier:number; startingEnergy:number }
export type SkillRulesVersion = 'legacy'|'rarity'
export interface CampaignBattleReceipt extends CampaignBattleReceiptV9 { skillRules:SkillRulesVersion; boardEffects?:BoardEffect[]; boardMoves?:number; energyInjections?: {tMs:number;amount:number}[]; boardReward?: {credits:number;heroXp:number;essence:number;equipXp:number} }
