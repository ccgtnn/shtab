import type { Faction, HeroStats } from './heroes'

export type Position = 'front'|'back'
export type Side = 'A'|'B'
export type Winner = Side|'timeout'
/** Values are absolute replacements at the specified star threshold. */
export type StarValue = number|{base:number;at3?:number;at5?:number}
export const starValue=(value:StarValue,stars:number):number=>typeof value==='number'?value:
  (stars>=5?value.at5:undefined)??(stars>=3?value.at3:undefined)??value.base
export type Target = 'self'|'target'|'lowestHpAlly'|'allAllies'|'allEnemies'|'backRowEnemy'|'frontEnemy'|'highestEnergyAlly'|'lowestEnergyAllies'|'attacker'|{randomEnemies:StarValue}
export type Modifier = 'attack'|'defense'|'attackSpeed'|'damageTaken'|'miss'|'energy'|'redirect'|'lifesteal'|'reflect'|'cleanse'|'copy'
interface EffectBase { target:Target; chance?:number; minStars?:number }
interface StatusFields { key:string; durationMs?:StarValue; maxStacks?:number; stacks?:StarValue }
export type Effect =
  | (EffectBase & {kind:'damage'; amount:StarValue; scale?:'attack'|'maxHp'|'damage'; hits?:StarValue; perDeathStack?:string})
  | (EffectBase & {kind:'heal'|'shield'; amount:StarValue; scale:'attack'|'maxHp'; durationMs?:StarValue})
  | (EffectBase & StatusFields & {kind:'buff'|'debuff'; modifier:Modifier; amount:StarValue; lowHpBonus?:number})
  | (EffectBase & StatusFields & {kind:'control'; control:'stun'|'blind'; amount:StarValue})
  | (EffectBase & StatusFields & {kind:'dot'; amount:StarValue; intervalMs:number})
  | (EffectBase & {kind:'summon'; key:string; durationMs:StarValue; amount:StarValue; speedBonus:StarValue})
export type Trigger = 'onAttack'|'onHitTaken'|'onAllyDamaged'|'onTick'|'onEnemyBuffGained'|'onTargetDeath'|'always'
export interface Passive {
  trigger:Trigger; effects:readonly Effect[]; every?:number; intervalMs?:StarValue; cooldownMs?:StarValue; cause?:'ult'
}
export interface SkillSet { passive:readonly Passive[]; ult:readonly Effect[] }
export interface SkillTextDetail { passive:string; ult:string; star3:string; star5:string }
export interface BattleUnitInput { id:string; heroId?:string; faction:Faction; position:Position; stats:HeroStats; stars:number; skills:SkillSet; energy?:number }
export interface BattleTeam { units:readonly BattleUnitInput[]; neuroSync?:number; attackMultiplier?:number; startingEnergy?:number }
export interface FactionRules { minCount:number; bonus:number; fullCount:number; fullBonus:number }
export const defaultFactionRules:FactionRules={minCount:3,bonus:.10,fullCount:5,fullBonus:.20}
export function calculateFactionBonus(factions:readonly (Faction|null)[],rules:FactionRules=defaultFactionRules):number {
  const counts=new Map<Faction,number>()
  for(const faction of factions)if(faction!==null)counts.set(faction,(counts.get(faction)??0)+1)
  const largest=Math.max(0,...counts.values())
  return largest>=rules.fullCount?rules.fullBonus:largest>=rules.minCount?rules.bonus:0
}
export interface BattleRules { tickMs:number; limitMs:number; damageK:number; attackEnergy:number; damageEnergyPerPercent:number; maxEnergy:number; faction:FactionRules }
export const defaultBattleRules:BattleRules={tickMs:100,limitMs:90_000,damageK:.6,attackEnergy:10,damageEnergyPerPercent:.5,maxEnergy:100,faction:defaultFactionRules}
export interface BattleEvent {
  tMs:number; type:'attack'|'damage'|'heal'|'shield'|'status-add'|'status-remove'|'energy'|'ult'|'summon'|'death'|'end'
  sourceId?:string; targetId?:string; amount?:number; hp?:number; maxHp?:number; shield?:number; energy?:number; status?:string; stacks?:number; expiresAtMs?:number; winner?:Winner; missed?:boolean; cause?:string
}
export interface BattleResult { winner:Winner; events:BattleEvent[]; durationMs:number }
