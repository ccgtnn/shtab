import { formatDecimal } from '../format-number'
import { effectiveHeroLevel,heroDefinition,heroStats,equipmentStats,equipmentSpeedBonus,heroPower,zeroInvestment,type SaveState,type EconomyConfig } from '../../meta'
import type { HeroDef,HeroProgress } from '../../core'

export const factions={aurora:'Аврора',abyss:'Бездна',forge:'Кузня',nebula:'Туманность',beyond:'Таинства'}
export const roles={tank:'Танк',fighter:'Боец',shooter:'Стрелок',mage:'Маг',support:'Поддержка'}
export const rarities=['SSR','SR','R'] as const
const rarityRank={R:0,SR:1,SSR:2}
export type CrewSort='power'|'level'|'stars'|'rarity'
export interface CrewFilters {
  faction:HeroDef['faction']|''
  role:HeroDef['role']|''
  rarity:HeroDef['rarity']|''
}
export const emptyCrewFilters=():CrewFilters=>({faction:'',role:'',rarity:''})
export interface CrewEntry {
  def:HeroDef
  hero:HeroProgress|null
  power:number
  inSquad:boolean
  effectiveLevel:number
  strongerThan?:{name:string;percent:number}
}
export const equalProgress:HeroProgress={level:100,stars:5,breakthroughs:[],invested:zeroInvestment()}
const byName=(a:CrewEntry,b:CrewEntry)=>a.def.name.localeCompare(b.def.name,'ru')||a.def.id.localeCompare(b.def.id)
const sortValue=(entry:CrewEntry,sort:CrewSort)=>({
  power:entry.power,level:entry.effectiveLevel,stars:entry.hero?.stars??0,rarity:rarityRank[entry.def.rarity],
}[sort])

export function selectCrew(entries:readonly CrewEntry[],filters:CrewFilters,sort:CrewSort):CrewEntry[]{
  return entries.filter(({def})=>(!filters.faction||def.faction===filters.faction)&&
    (!filters.role||def.role===filters.role)&&(!filters.rarity||def.rarity===filters.rarity))
    .sort((a,b)=>sortValue(b,sort)-sortValue(a,sort)||byName(a,b))
}

export function crewEntries(state:SaveState,config:EconomyConfig):CrewEntry[]{
  const entries=Object.entries(state.heroes).flatMap(([id,hero]):CrewEntry[]=>{
    const def=heroDefinition(id,config)
    if(!def)return []
    const effectiveLevel=effectiveHeroLevel(state,id)
    const stats=equipmentStats(heroStats(def,{...hero,level:effectiveLevel},config),state,id,config)
    const power=heroPower({stats,equipmentSpeedBonus:equipmentSpeedBonus(state,id,config)})
    return [{def,hero,power,effectiveLevel,inSquad:state.squad.includes(id)}]
  })
  const weakest=entries.filter(card=>card.inSquad).sort((a,b)=>a.power-b.power||byName(a,b))[0]
  for(const entry of entries){
    if(weakest&&!entry.inSquad&&entry.power>weakest.power&&weakest.power>0)
      entry.strongerThan={name:weakest.def.name,percent:100*(entry.power-weakest.power)/weakest.power}
  }
  return selectCrew(entries,emptyCrewFilters(),'power')
}

export function catalogEntries(owned:readonly CrewEntry[],config:EconomyConfig):CrewEntry[]{
  const byId=new Map(owned.map(entry=>[entry.def.id,entry]))
  return config.heroes.catalog.flatMap(identity=>{
    const def=heroDefinition(identity.id,config)
    if(!def)return []
    const power=heroPower({stats:heroStats(def,equalProgress,config)})
    const current=byId.get(def.id)
    return [current?{...current,power}:{def,hero:null,power,inSquad:false,effectiveLevel:0}]
  })
}

export function comparisonPercent(value:number){
  return value<.1?'<0,1':formatDecimal(value)
}
