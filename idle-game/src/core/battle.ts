import type { Faction, HeroStats, Rarity } from './heroes'

export type Position = 'front'|'back'
export type Side = 'A'|'B'
export type Winner = Side|'timeout'
/** Values are absolute replacements at the rarity's first/second upgrade.
 * Explicit at3/at5 remain supported for legacy callers. No rarity = historical rules. */
export type StarValue = number|{base:number;first?:number;second?:number;at3?:number;at5?:number}
export const upgradeThresholds=(rarity?:Rarity):readonly [number,number]=>rarity==='R'?[2,3]:rarity==='SR'?[3,4]:[3,5]
export const starValue=(value:StarValue,stars:number,rarity?:Rarity):number=>{
  if(typeof value==='number')return value
  const [first,second]=upgradeThresholds(rarity)
  return (stars>=second?value.second:undefined)??(stars>=first?value.first:undefined)??(stars>=5?value.at5:undefined)??(stars>=3?value.at3:undefined)??value.base
}
export type Target = 'self'|'target'|'lowestHpAlly'|'lowestHpEnemy'|'allAllies'|'allEnemies'|'backRowEnemy'|'frontEnemy'|'frontRowEnemies'|'highestAttackEnemy'|'highestEnergyAlly'|'lowestEnergyAllies'|'attacker'|'frontRowAllies'|'lowestEnergyAlly'|'attackTarget'|'lowestHpBackEnemy'|'randomBackEnemy'|'backRowEnemiesExceptTarget'|'lowestHpOtherAlly'|'lowestHpDebuffedAlly'|{highestAttackEnemies:StarValue}|{lowestHpOtherAllies:StarValue}|{nearestEnemies:StarValue}|{randomEnemies:StarValue}|{randomDistinctEnemies:StarValue;group?:string}|{lowestEnergyAlly:StarValue}
export type Modifier = 'attack'|'defense'|'attackSpeed'|'damageTaken'|'miss'|'energy'|'redirect'|'lifesteal'|'reflect'|'cleanse'|'copy'|'shieldDamage'|'lowHpDamage'|'taunt'|'backRowDamage'|'healingReceived'|'reverseHealing'|'deferDamage'|'illusion'|'dodge'|'energyGain'
interface EffectBase { target:Target; chance?:number; minStars?:number; minUpgrade?:1|2 }
interface StatusFields { key:string; durationMs?:StarValue; maxStacks?:number; stacks?:StarValue }
export type Effect =
  | (EffectBase & {kind:'damage'; amount:StarValue; scale?:'attack'|'maxHp'|'damage'; hits?:StarValue; perDeathStack?:string; bonusPerStack?:{key:string;amount:StarValue}; consumeStacks?:string; shieldBonus?:{fraction:StarValue;cap:StarValue}; dispelMissBonus?:StarValue; mark?:{durationMs:StarValue;damageTaken:StarValue}})
  | (EffectBase & {kind:'heal'|'shield'; amount:StarValue; scale:'attack'|'maxHp'|'sourceMaxHp'; durationMs?:StarValue; key?:string; shieldBurst?:{fraction:StarValue;cap:StarValue}})
  | (EffectBase & StatusFields & {kind:'buff'|'debuff'; modifier:Modifier; amount:StarValue; scale?:'strongestAllyAttack'; lowHpBonus?:number; targetHpBelow?:number; condition?:'shielded'; healingDamageCap?:number})
  | (EffectBase & StatusFields & {kind:'control'; control:'stun'|'blind'|'taunt'|'sleep'; amount:StarValue;sleepHeal?:StarValue})
  | (EffectBase & StatusFields & {kind:'dot'; amount:StarValue; intervalMs:number})
  | (EffectBase & {kind:'bomb';amount:StarValue;delayMs:StarValue;stunMs?:StarValue})
  | (EffectBase & {kind:'rewind';amount:StarValue;windowMs:StarValue;cap:number})
  | (EffectBase & {kind:'illusion';amount:StarValue;durationMs:StarValue;energyOnBlock:StarValue})
  | (EffectBase & {kind:'dispel';amount:StarValue;all?:boolean;polarity?:'positive'|'negative'})
  | (EffectBase & {kind:'deferDamage';key:string;amount:StarValue;intervalMs:number;ticks:number})
  | (EffectBase & {kind:'clearDebt';amount:StarValue})
  | (EffectBase & {kind:'rescue';key:string;amount:StarValue;durationMs?:StarValue;revive?:boolean;fallbackHeal?:StarValue})
  | (EffectBase & {kind:'exile';amount:StarValue;durationMs:StarValue;bossDurationFactor:number})
  | (EffectBase & {kind:'repeatUlt';amount:StarValue;fallbackDamage:StarValue})
  | (EffectBase & {kind:'summonHero';amount:StarValue;durationMs:StarValue})
  | (EffectBase & {kind:'recoil';amount:StarValue})
  | (EffectBase & {kind:'summon'; key:string; durationMs:StarValue; amount:StarValue; speedBonus:StarValue})
export type Trigger = 'onAttack'|'onAttacked'|'onHitTaken'|'onAllyDamaged'|'onTick'|'onEnemyBuffGained'|'onTargetDeath'|'always'|'onAllyLethal'|'onDispel'|'onAnyDeath'|'onDodge'|'onAllySurvivedHit'
export interface Passive {
  targetSide?:'ally';
  trigger:Trigger; effects:readonly Effect[]; every?:StarValue; includeMissOrKill?:boolean; intervalMs?:StarValue; cooldownMs?:StarValue; cause?:'ult'; oncePerBattle?:boolean; connectedHits?:boolean; uniqueTargets?:boolean; whileExiled?:boolean; targetPosition?:Position; targetHpBelow?:StarValue
}
export interface SkillSet { passive:readonly Passive[]; ult:readonly Effect[] }
export interface SkillTextDetail { passive:string; ult:string; firstUpgrade:string; secondUpgrade:string }
export interface BattleUnitInput { reinforcements?:readonly BattleUnitInput[]; id:string; heroId?:string; rarity?:Rarity; faction:Faction; position:Position; stats:HeroStats; stars:number; skills:SkillSet; energy?:number; boss?:boolean }
export interface BattleTeam { units:readonly BattleUnitInput[]; neuroSync?:number; attackMultiplier?:number; startingEnergy?:number }
export interface FactionRules { minCount:number; bonus:number; fullCount:number; fullBonus:number }
export const defaultFactionRules:FactionRules={minCount:3,bonus:.10,fullCount:5,fullBonus:.20}
export function calculateFactionBonus(factions:readonly (Faction|null)[],rules:FactionRules=defaultFactionRules):number {
  const counts=new Map<Faction,number>()
  for(const faction of factions)if(faction!==null&&faction!=='beyond')counts.set(faction,(counts.get(faction)??0)+1)
  const largest=Math.max(0,...counts.values())+factions.filter(f=>f==='beyond').length
  return largest>=rules.fullCount?rules.fullBonus:largest>=rules.minCount?rules.bonus:0
}
export interface BattleRules { tickMs:number; limitMs:number; damageK:number; attackEnergy:number; damageEnergyPerPercent:number; maxEnergy:number; faction:FactionRules }
export const defaultBattleRules:BattleRules={tickMs:100,limitMs:90_000,damageK:.6,attackEnergy:10,damageEnergyPerPercent:.5,maxEnergy:100,faction:defaultFactionRules}
export const boardEffectKinds=['energy','rage','shield','heal','strike'] as const
export type BoardEffectKind=typeof boardEffectKinds[number]
export interface BoardEffect { readonly tMs:number; readonly kind:BoardEffectKind; readonly amount:number }
export interface BattleEvent {
  unit?:BattleUnitInput; removed?:boolean;
  boardEffect?:BoardEffectKind
  tMs:number; type:'attack'|'damage'|'heal'|'shield'|'status-add'|'status-remove'|'energy'|'ult'|'summon'|'death'|'end'
  sourceId?:string; targetId?:string; amount?:number; hp?:number; maxHp?:number; shield?:number; energy?:number; status?:string; stacks?:number; expiresAtMs?:number; winner?:Winner; missed?:boolean; cause?:string
}
export interface BattleResult { winner:Winner; events:BattleEvent[]; durationMs:number }
