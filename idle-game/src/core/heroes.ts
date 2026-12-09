import type { SkillSet, SkillTextDetail } from './battle'
export type Faction = 'aurora' | 'abyss' | 'forge' | 'nebula' | 'beyond'
export type Role = 'tank' | 'fighter' | 'shooter' | 'mage' | 'support'
export type Rarity = 'R' | 'SR' | 'SSR'
export interface HeroStats { hp:number; attack:number; defense:number; attackSpeed:number }
/** Center relative to width/height; square side relative to width. */
export interface PortraitCrop { cx:number; cy:number; size:number }
export interface HeroIdentity { id:string; name:string; faction:Faction; role:Role; rarity:Rarity; skillText:string; lore?:string; portraitSource?:string; portraitCrop:PortraitCrop; skills?:SkillSet; skillDetails?:SkillTextDetail }
export interface HeroDef extends HeroIdentity { baseStats:HeroStats }
export interface HeroInvestment { heroXp:number; credits:number; essence:number }
export interface HeroProgress {
  level:number; stars:number; breakthroughs:number[]; invested:HeroInvestment
}
export type Squad = [string|null,string|null,string|null,string|null,string|null]

export type HeroGrantKind = 'new'|'star'|'shard'
export interface HeroGrantOutcome { id:string; kind:HeroGrantKind }
