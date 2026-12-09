import { isSummonOnly } from './beyond'
import type { GameDay } from '../core'
import { economyConfig, currencies, zeroAmounts, type Amounts, type EconomyConfig } from './economy/config'
import { allReward, mergeReward } from './economy/rewards'
import { afkRate } from './ship'
import { addDrop, equipmentSlots, equipmentRarities, equipmentFactions, rollEquipment, type EquipmentItem } from './equipment'
import { grant, heroDefinition } from './heroes'
import type { SaveState } from './state'

export interface GiftRewards {
 resources:Amounts
 items:Record<string,number>
 equipment:Pick<EquipmentItem,'slot'|'rarity'|'faction'>[]
}
export interface ItemGrant {itemId:string;count:number;rewards?:GiftRewards}
export type ItemAction={type:'open-item';itemId:string;count?:number;heroId?:string}|{type:'open-gifts'}
export const isGiftId=(id:string)=>id==='gift'||/^gift-[1-9][0-9]*$/.test(id)
export const itemDefinition=(id:string,config:EconomyConfig=economyConfig)=>
 config.items.find(item=>item.id===(/^gift-[1-9][0-9]*$/.test(id)?'gift':id))
export const cloneGift=(gift:GiftRewards):GiftRewards=>({
 resources:{...gift.resources},items:{...gift.items},equipment:gift.equipment.map(item=>({...item})),
})
export const initialInventory=()=>({
 inventory:{gift:1} as Record<string,number>,
 inventorySerial:0,
 inventoryGifts:{gift:{resources:{...zeroAmounts(),crystals:300},items:{ticket:1},equipment:[]}} as Record<string,GiftRewards>,
})
const positiveCount=(count:number)=>Number.isSafeInteger(count)&&count>0
export function validGift(gift:GiftRewards,config:EconomyConfig=economyConfig){
 if(!gift||typeof gift!=='object'||!gift.resources||!gift.items||!Array.isArray(gift.equipment))return false
 return currencies.every(key=>Number.isSafeInteger(gift.resources[key])&&gift.resources[key]>=0)&&
 Object.entries(gift.items).every(([id,count])=>id!=='gift'&&!id.startsWith('gift-')&&Boolean(itemDefinition(id,config))&&positiveCount(count))&&
 gift.equipment.every(item=>Boolean(item)&&equipmentSlots.includes(item.slot)&&equipmentRarities.includes(item.rarity)&&
   (item.rarity==='legendary'||item.rarity==='mythic'
    ?Boolean(item.faction&&equipmentFactions.some(faction=>faction===item.faction)):item.faction===undefined))
}
// Mutates a private command/event draft after validating the complete grant.
export function grantItems(state:SaveState,items:readonly ItemGrant[],config:EconomyConfig=economyConfig):boolean {
 const pending:Record<string,number>={}
 for(const item of items){
  if(!positiveCount(item.count)||!itemDefinition(item.itemId,config))return false
  if(item.itemId==='gift'){
   if(!item.rewards||!validGift(item.rewards,config))return false
  }else if(item.rewards||item.itemId.startsWith('gift-')&&!Object.hasOwn(state.inventoryGifts,item.itemId))return false
  pending[item.itemId]=(pending[item.itemId]??0)+item.count
  if(!Number.isSafeInteger((state.inventory[item.itemId]??0)+pending[item.itemId]!))return false
 }
 const gifts=items.filter(item=>item.itemId==='gift').length
 if(!Number.isSafeInteger(state.inventorySerial+gifts))return false
 for(const item of items){
  const id=item.itemId==='gift'?'gift-'+(++state.inventorySerial):item.itemId
  if(item.rewards)state.inventoryGifts[id]=cloneGift(item.rewards)
  state.inventory[id]=(state.inventory[id]??0)+item.count
 }
 return true
}
export function applyItemAction(state:SaveState,command:Extract<ItemAction,{type:'open-item'}>,config:EconomyConfig,day?:GameDay) {
 const count=command.count??1,id=command.itemId
 if(!positiveCount(count)||!Object.hasOwn(state.inventory,id)||(state.inventory[id]??0)<count||!itemDefinition(id,config))return null
 const reward=zeroAmounts()
 state.equipment.lastDrops=[]
 if(id==='ssr-token'){
  const hero=command.heroId&&heroDefinition(command.heroId,config)
  if(!hero||isSummonOnly(hero.id)||hero.rarity!=='SSR'||(state.heroes[hero.id]?.stars??0)+count>config.heroes.rarityCap.SSR)return null
  for(let n=0;n<count;n++)if(!grant(state,hero,config).ok)return null
 }else if(id==='ticket'){
  if(!Number.isSafeInteger(state.freeSummons+count))return null
  state.freeSummons+=count
 }else if(id==='capsule-8'||id==='capsule-24'){
  mergeReward(reward,allReward(state,(id==='capsule-8'?8:24)*count*afkRate(state,config,day)/24,config))
 }else if(id==='gear-box-epic'||id==='gear-box-legendary'){
  if(!Number.isSafeInteger(state.equipment.serial+count))return null
  for(let n=0;n<count;n++)addDrop(state,rollEquipment(state.equipment,state.maxReachedChapter,id==='gear-box-epic'?'epic':'legendary',config),config)
 }else{
  const gift=state.inventoryGifts[id]
  if(!gift||!validGift(gift,config)||!Number.isSafeInteger(state.equipment.serial+gift.equipment.length*count))return null
  for(const key of currencies)reward[key]=gift.resources[key]*count
  if(!grantItems(state,Object.entries(gift.items).map(([itemId,quantity])=>({itemId,count:quantity*count})),config))return null
  for(let n=0;n<count;n++)for(const equipment of gift.equipment){
   addDrop(state,{...equipment,id:'eq-'+(++state.equipment.serial),level:0,tier:0,investedXp:0},config)
  }
 }
 if(currencies.some(key=>!Number.isFinite(reward[key])||reward[key]<0||!Number.isSafeInteger(Math.floor(state.balances[key]+reward[key]+state.pendingFractions[key]))))return null
 state.inventory[id]!-=count
 if(state.inventory[id]===0){delete state.inventory[id];delete state.inventoryGifts[id]}
 return reward
}

// Called only on applyCommand's private draft: a failure discards every partial opening.
export function applyOpenGifts(state:SaveState,config:EconomyConfig,day?:GameDay){
 const gifts=Object.entries(state.inventory).filter(([id])=>isGiftId(id))
 if(!gifts.length)return null
 const reward=zeroAmounts(),drops:SaveState['equipment']['lastDrops']=[]
 for(const [itemId,count] of gifts){
  const opened=applyItemAction(state,{type:'open-item',itemId,count},config,day)
  if(!opened)return null
  mergeReward(reward,opened)
  drops.push(...state.equipment.lastDrops)
 }
 if(currencies.some(key=>!Number.isSafeInteger(reward[key])||!Number.isSafeInteger(Math.floor(state.balances[key]+reward[key]+state.pendingFractions[key])))||!Number.isSafeInteger(state.equipment.equipXp))return null
 state.equipment.lastDrops=drops
 return reward
}
