import { currencies,isGiftId,zeroAmounts,type SaveState,type GiftRewards,type EquipmentItem } from '../../meta'
export type GiftEntry={id:string;count:number;rewards:GiftRewards|undefined}
export type GiftContents={resources:GiftRewards['resources'];items:GiftRewards['items'];equipment:(Pick<EquipmentItem,'slot'|'rarity'|'faction'>&{count:number})[]}
const gearKey=(item:GiftRewards['equipment'][number])=>JSON.stringify([item.rarity,item.slot,item.faction??null])
export function giftEntries(state:SaveState):GiftEntry[]{
 return Object.entries(state.inventory).filter(([id])=>isGiftId(id)).map(([id,count])=>({id,count,rewards:state.inventoryGifts[id]}))
}
export function giftContents(entries:readonly GiftEntry[]):GiftContents{
 const resources=zeroAmounts(),items:Record<string,number>={},gear=new Map<string,GiftContents['equipment'][number]>()
 for(const {count,rewards} of entries){
  if(!rewards)continue
  for(const key of currencies)resources[key]+=rewards.resources[key]*count
  for(const [id,quantity] of Object.entries(rewards.items))items[id]=(items[id]??0)+quantity*count
  for(const item of rewards.equipment){
   const key=gearKey(item),existing=gear.get(key)
   if(existing)existing.count+=count
   else gear.set(key,{...item,count})
  }
 }
 return {resources,items,equipment:[...gear.values()]}
}
export function groupGifts(entries:readonly GiftEntry[]){
 const groups=new Map<string,{key:string;ids:string[];count:number;contents:GiftContents;available:boolean}>()
 for(const entry of entries){
  const gift=entry.rewards
  const key=gift?JSON.stringify([currencies.map(c=>gift.resources[c]),Object.entries(gift.items).sort(([a],[b])=>a.localeCompare(b)),gift.equipment.map(gearKey).sort()]):'missing:'+entry.id
  const existing=groups.get(key)
  if(existing){existing.ids.push(entry.id);existing.count+=entry.count}
  else groups.set(key,{key,ids:[entry.id],count:entry.count,contents:giftContents([{...entry,count:1}]),available:Boolean(gift)})
 }
 return [...groups.values()]
}
