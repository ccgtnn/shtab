import { battleBarkContent } from './content/battle-barks'
import { hash,trustData } from './trust'
import type { Mood } from './arcs'
import type { CabinsFacts,CabinsState } from './logic'
export interface BattleBark {heroId:string;mood:Mood;text:string}
export interface BattleBarkPools {flags:readonly {flag:string;text:string}[];late:readonly string[];low:readonly string[];middle:readonly string[];high:readonly string[]}
export type BattleBarkPicker=(cabinsState:CabinsState,facts:CabinsFacts,squadHeroIds:readonly string[],battleSeed:number,isBoss:boolean)=>BattleBark|null
/** A fresh picker represents a browser session. History never enters the save or combat RNG.
 * Identical seed sequences and session history produce identical bark sequences. */
export function createBattleBarkSession():BattleBarkPicker {
 let previous:string|null=null
 return (cabinsState,facts,squadHeroIds,battleSeed,isBoss)=>{
  const miss=()=>{previous=null;return null}
  if(!Number.isSafeInteger(battleSeed)||!isBoss&&hash(battleSeed+'|battle-bark-chance')%100>=35)return miss()
  let data:ReturnType<typeof trustData>
  try{data=trustData(cabinsState)}catch{return miss()}
  const candidates=[...new Set(squadHeroIds)].filter(id=>battleBarkContent[id]&&(data.heroes[id]?.trust??0)>=10)
  if(!candidates.length)return miss()
  const heroId=candidates[hash(battleSeed+'|battle-bark-hero')%candidates.length]!,room=data.heroes[heroId]!,content=battleBarkContent[heroId]!
  const flags=content.flags.filter(line=>room.flags.includes(line.flag)).map(line=>line.text)
  const late=facts.yesterday?.sleep_logged&&!facts.yesterday.bed_before_target
  const trustPool=room.trust>=75?content.high:room.trust>=40?content.middle:content.low
  const pools=[flags,late?content.late:[],trustPool]
  // A singleton priority pool cannot repeat: continue down the priority list instead.
  const pool=pools.map(lines=>lines.filter(text=>text!==previous)).find(lines=>lines.length)
  if(!pool)return miss()
  const text=pool[hash(battleSeed+'|battle-bark-line')%pool.length]!
  previous=text
  return {heroId,mood:'calm',text}
 }
}
/** @deprecated Create a picker with createBattleBarkSession for each game session. */
export const battleBark:BattleBarkPicker=createBattleBarkSession()
