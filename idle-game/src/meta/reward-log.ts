import { dayOrdinal } from '../core'
import type { GameDay } from '../core'
import { currencies, zeroAmounts, type Amounts } from './economy/config'
import type { SaveState, RewardLogEntry, RewardLogItem } from './state'
export interface RewardPart { source:string; amounts:Amounts; factDay?:GameDay }
export function appendRewardLog(state:SaveState, entry:RewardLogEntry) {
  const newest=state.rewardLog.reduce((latest,row)=>Math.max(latest,dayOrdinal(row.day)),dayOrdinal(entry.day))
  const cutoff=newest-29
  state.rewardLog=state.rewardLog.filter(row=>dayOrdinal(row.day)>=cutoff)
  if(dayOrdinal(entry.day)<cutoff)return
  const prior=state.rewardLog.find(row=>row.day===entry.day&&row.source===entry.source&&row.factDay===entry.factDay)
  if(prior){
    prior.count+=entry.count;prior.lastAtMs=Math.max(prior.lastAtMs,entry.lastAtMs)
    for(const currency of currencies)prior.amounts[currency]+=entry.amounts[currency]
    for(const item of entry.items){
      const existing=prior.items.find(value=>value.kind===item.kind&&value.id===item.id)
      if(existing)existing.count+=item.count
      else prior.items.push({...item})
    }
  }else state.rewardLog.push(entry)
  state.rewardLog.sort((a,b)=>b.day.localeCompare(a.day)||b.lastAtMs-a.lastAtMs)
  state.rewardLog=state.rewardLog.slice(0,400)
}
export function rewardSource(command:string) {
  if(command==='battle-start'||command==='battle-resolve')return 'campaign'
  if(command.startsWith('summon-'))return 'summon'
  return ({'tree-light':'new-year-tree',TRAINING_ROUND:'brain-training',COLLECT_AFK:'afk','safe-collect':'safe-interest','claim-chest':'ssr-chest','claim-advent':'advent','open-gifts':'gifts','open-item':'items','tower-battle':'tower'} as Record<string,string>)[command]??command
}
export function receivedItems(before:SaveState,after:SaveState):RewardLogItem[] {
  const items:RewardLogItem[]=[]
  for(const [id,count] of Object.entries(after.inventory)){
    const added=count-(before.inventory[id]??0)
    if(added>0)items.push({kind:'item',id:id.startsWith('gift-')?'gift':id,count:added})
  }
  for(const [id,hero] of Object.entries(after.heroes)){
    const added=hero.stars-(before.heroes[id]?.stars??0)
    if(added>0)items.push({kind:'hero',id,count:added})
  }
  const oldEquipment=new Set(before.equipment.items.map(item=>item.id))
  for(const item of after.equipment.items)if(!oldEquipment.has(item.id))items.push({kind:'equipment',id:item.rarity+':'+item.slot,count:1})
  for(const [id,count] of [['shards',after.shards-before.shards],['ticket',after.freeSummons-before.freeSummons],['equipment-xp',after.equipment.equipXp-before.equipment.equipXp]] as const)if(count>0)items.push({kind:'item',id,count})
  const grouped=new Map<string,RewardLogItem>()
  for(const item of items){
    const key=item.kind+':'+item.id,prior=grouped.get(key)
    if(prior)prior.count+=item.count
    else grouped.set(key,{...item})
  }
  return [...grouped.values()]
}
/** Allocate actual integer wallet receipts across their causes, including carried fractions. */
export function recordRewardLog(state:SaveState,day:GameDay,nowMs:number,parts:RewardPart[],actual:Amounts,items:RewardLogItem[]) {
  if(!parts.length)return
  const positive=parts.filter(part=>currencies.some(currency=>part.amounts[currency]>0))
  if(positive.length)parts=positive
  const entries=parts.map(part=>({day,source:part.source,count:1,lastAtMs:nowMs,amounts:zeroAmounts(),factDay:part.factDay,items:[] as RewardLogItem[]}))
  for(const currency of currencies){
    const total=parts.reduce((sum,part)=>sum+part.amounts[currency],0)
    let accumulated=0,allocated=0
    parts.forEach((part,index)=>{
      accumulated+=part.amounts[currency]
      const target=index===parts.length-1?actual[currency]:total>0?Math.min(actual[currency],Math.floor(actual[currency]*accumulated/total)):0
      entries[index]!.amounts[currency]=target-allocated;allocated=target
    })
  }
  entries[0]!.items=items
  for(const entry of entries)if(currencies.some(currency=>entry.amounts[currency]>0)||entry.items.length)appendRewardLog(state,entry)
}
