import { effectiveHeroLevel,heroDefinition,heroStats,equipmentStats,equipmentSpeedBonus,positionFor,teamPower,type SaveState,type EconomyConfig } from '../../meta'
import type { HeroDef,HeroProgress } from '../../core'

export const factions={aurora:'Аврора',abyss:'Бездна',forge:'Кузня',nebula:'Туманность'}
export const roles={tank:'Танк',fighter:'Боец',shooter:'Стрелок',mage:'Маг',support:'Поддержка'}
const rarityRank={R:0,SR:1,SSR:2}
export interface CrewEntry {
  def:HeroDef; hero:HeroProgress; power:number; inSquad:boolean; effectiveLevel:number
}

export function crewEntries(state:SaveState,config:EconomyConfig):CrewEntry[]{
  return Object.entries(state.heroes).flatMap(([id,hero])=>{
    const def=heroDefinition(id,config)
    if(!def)return []
    const effectiveLevel=effectiveHeroLevel(state,id)
    const stats=equipmentStats(heroStats(def,{...hero,level:effectiveLevel},config),state,id,config)
    // The campaign's power formula, without situational squad/ship/training bonuses.
    const power=teamPower([{id,heroId:id,position:positionFor(def),stats,stars:hero.stars,level:effectiveLevel,scale:1,equipmentSpeedBonus:equipmentSpeedBonus(state,id,config)}],config)
    return [{def,hero,power,effectiveLevel,inSquad:state.squad.includes(id)}]
  }).sort((a,b)=>b.power-a.power||rarityRank[b.def.rarity]-rarityRank[a.def.rarity]||a.def.name.localeCompare(b.def.name,'ru')||a.def.id.localeCompare(b.def.id))
}
