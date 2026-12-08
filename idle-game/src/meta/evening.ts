import type { GameDay } from '../core'
import type { SaveState } from './state'
import { economyConfig,type EconomyConfig } from './economy/config'
import { trainingHour } from './training'
export type EveningPhase='day'|'evening'|'sleep'
export function eveningPhase(correctedNowMs:number,config:EconomyConfig=economyConfig):EveningPhase{
 const hour=trainingHour(correctedNowMs,config)
 return hour>=23||hour<4?'sleep':hour>=22?'evening':'day'
}
export function eveningIndex(day:GameDay,count:number,salt=''){
 let hash=2166136261
 for(const char of day+salt)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0
 return count>0?hash%count:0
}
export function eveningCompanion(state:SaveState,day:GameDay){
 const heroes=economyConfig.heroes.catalog.filter(h=>Object.hasOwn(state.heroes,h.id)).sort((a,b)=>a.id.localeCompare(b.id))
 return heroes[eveningIndex(day,heroes.length,'crew')]??null
}
