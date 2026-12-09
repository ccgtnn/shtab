import { dayOrdinal,dayFromOrdinal,next,type GameDay,type Faction } from '../../idle-game/src/core'
import { type EconomyConfig } from '../../idle-game/src/meta/economy/config'
import { isSummonOnly } from '../../idle-game/src/meta/beyond'
import { grant,heroDefinition } from '../../idle-game/src/meta/heroes'
import type { SaveState } from '../../idle-game/src/meta/state'
export interface FactionChestEvent {id:GameDay;end:GameDay;faction:Exclude<Faction,'beyond'>;season:number;year:number}
export const factionNames:Record<Exclude<Faction,'beyond'>,string>={aurora:'Аврора',abyss:'Бездна',forge:'Кузня',nebula:'Туманность'}
export function factionChestSchedule(year:number):FactionChestEvent[]{
 if(!Number.isInteger(year)||year<2026||year>9998)return []
 let rng=(year^0x46ac710b)>>>0
 const roll=()=>{const r=next(rng);rng=r.nextState;return r.value}
 const shuffle=()=>{
  const values:Exclude<Faction,'beyond'>[]=['aurora','abyss','forge','nebula']
  for(let i=values.length-1;i>0;i--){const j=Math.floor(roll()*(i+1));[values[i],values[j]]=[values[j]!,values[i]!]}
  return values
 }
 const first=shuffle(),second=shuffle()
 if(first[3]===second[0])[second[0],second[1]]=[second[1]!,second[0]!]
 const factions=[...first,...second],events:FactionChestEvent[]=[]
 const bounds=[`${year}-12-01`,`${year+1}-03-01`,`${year+1}-06-01`,`${year+1}-09-01`,`${year+1}-12-01`]
 for(let season=0;season<4;season++){
  const candidates:number[]=[],end=dayOrdinal(bounds[season+1]!)-1
  for(let day=dayOrdinal(bounds[season]!);day+6<=end;day++)if((day+3)%7===0&&day>=dayOrdinal('2026-12-21'))candidates.push(day)
  if(candidates.length<4)continue
  const half=Math.floor(candidates.length/2)
  for(const [slot,index] of [Math.floor(roll()*(half-1)),half+Math.floor(roll()*(candidates.length-half-1))].entries()){
   const start=candidates[index]!
   events.push({id:dayFromOrdinal(start),end:dayFromOrdinal(start+6),faction:factions[season*2+slot]!,season,year})
  }
 }
 return events
}
export function factionChestWindow(day:GameDay){
 const ordinal=dayOrdinal(day);if(!Number.isFinite(ordinal))return null
 const year=Number(day.slice(0,4))-(day.slice(5,7)==='12'?0:1)
 const events=[...factionChestSchedule(year),...factionChestSchedule(year+1)]
 const active=events.find(e=>e.id<=day&&e.end>=day)
 const event=active??events.find(e=>dayOrdinal(e.id)-ordinal>0&&dayOrdinal(e.id)-ordinal<=7)
 return event?{event,active:Boolean(active),days:active?dayOrdinal(event.end)-ordinal+1:dayOrdinal(event.id)-ordinal}:null
}
export type FactionChestCommand={type:'faction-chest-buy';eventId:string;index:number}
export function applyFactionChest(draft:SaveState,command:FactionChestCommand,day:GameDay,config:EconomyConfig):'INVALID_COMMAND'|'INSUFFICIENT_RESOURCES'|undefined {
 const window=factionChestWindow(day),old=draft.factionChest
 if(!window?.active||window.event.id!==command.eventId||old.eventId!==null&&old.eventId>command.eventId)return 'INVALID_COMMAND'
 const bought=old.eventId===command.eventId?old.bought:0
 const price=config.factionChest.prices[bought]
 if(!Number.isInteger(command.index)||command.index!==bought||price===undefined)return 'INVALID_COMMAND'
 if(draft.balances.crystals<price)return 'INSUFFICIENT_RESOURCES'
 const pool=config.heroes.catalog.filter(h=>h.rarity==='SSR'&&!isSummonOnly(h.id)&&h.faction===window.event.faction)
 if(!pool.length)return 'INVALID_COMMAND'
 const draw=next(old.rng),hero=pool[Math.floor(draw.value*pool.length)]!
 const definition=heroDefinition(hero.id,config);if(!definition)return 'INVALID_COMMAND'
 const result=grant(draft,definition,config);if(!result.ok)return 'INVALID_COMMAND'
 draft.balances.crystals-=price
 draft.factionChest={eventId:command.eventId,bought:bought+1,rng:draw.nextState}
 draft.lastSummon=[{id:hero.id,kind:result.value}]
}
