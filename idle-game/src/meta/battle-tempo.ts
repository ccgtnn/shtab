import type { HeroStats } from '../core'
import { economyConfig,type EconomyConfig } from './economy/config'

/** Snapshot-only normalization. Never apply while replaying an existing receipt. */
export function normalizeBattleSpeed<T extends {stats:HeroStats;reinforcements?:readonly {stats:HeroStats}[]}>(teamA:readonly T[],teamB:readonly T[],config:EconomyConfig=economyConfig){
  const units=[...teamA,...teamB]
  const mean=units.reduce((sum,u)=>sum+u.stats.attackSpeed,0)/Math.max(1,units.length)
  const k=Math.max(1,mean/config.battle.meanAttackSpeed)
  const normalize=(team:readonly T[]):T[]=>team.map(u=>{
    const copy={...u,stats:{...u.stats,attackSpeed:u.stats.attackSpeed/k}}
    if(u.reinforcements)copy.reinforcements=u.reinforcements.map(ally=>({...ally,stats:{...ally.stats,attackSpeed:ally.stats.attackSpeed/k}}))
    return copy
  })
  return {teamA:normalize(teamA),teamB:normalize(teamB)}
}
