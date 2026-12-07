import { activeSeason } from './seasons'
import { next,type GameDay,type Faction,type HeroStats } from '../core'
import { economyConfig,type EconomyConfig } from './economy/config'
import { heroDefinition,heroStats } from './heroes'
import type { SaveState } from './state'
import { effectiveHeroLevel } from './resonance'
export const equipmentSlots=['weapon','armor','shield','booster'] as const
export const equipmentRarities=['common','rare','epic','legendary','mythic'] as const
export const equipmentFactions=['aurora','abyss','forge','nebula'] as const
export type EquipmentSlot=typeof equipmentSlots[number]
export type EquipmentRarity=typeof equipmentRarities[number]
export interface EquipmentItem {id:string;slot:EquipmentSlot;rarity:EquipmentRarity;level:number;faction?:Faction;tier:number;boundHeroId?:string;investedXp:number}
export interface EquipmentDrop {item:EquipmentItem;salvaged:boolean;equipXp:number}
export interface EquipmentState {
 items:EquipmentItem[];equipped:Record<string,Partial<Record<EquipmentSlot,string>>>;equipXp:number;rng:number;serial:number;afkHours:number;lastDrops:EquipmentDrop[];battleDrops:EquipmentDrop[]
}
type LegacyEquipmentItem=Omit<EquipmentItem,'tier'|'boundHeroId'|'investedXp'>
type LegacyEquipmentDrop=Omit<EquipmentDrop,'item'>&{item:LegacyEquipmentItem}
export type LegacyEquipmentState=Omit<EquipmentState,'items'|'lastDrops'|'battleDrops'>&{
 items:LegacyEquipmentItem[]
 lastDrops:LegacyEquipmentDrop[]
 battleDrops:LegacyEquipmentDrop[]
}
export type EquipmentAction={type:'equip';heroId:string;itemId:string}|{type:'unequip';heroId:string;slot:EquipmentSlot}|{type:'upgrade-equipment';itemId:string}|{type:'refine-equipment';itemId:string;sacrificeId:string;targetTier:number}|{type:'dismantle';ids:string[]}|{type:'equip-best-squad'}|{type:'equip-best-hero';heroId:string}
export function initialEquipment(seed:number):EquipmentState{
 return {items:[],equipped:{},equipXp:0,rng:next((seed^0x51ed270b)>>>0).nextState,serial:0,afkHours:0,lastDrops:[],battleDrops:[]}
}
export function equipmentBonus(item:EquipmentItem,faction:Faction,config:EconomyConfig=economyConfig){
 const c=config.equipment
 return c.base[item.rarity]*(1+c.levelStep*item.level)*c.refinement.statGrowth**item.tier*(item.slot==='booster'?c.boosterFactor:1)*(item.faction===faction?c.factionFactor:1)
}
export function equippedItem(state:SaveState,heroId:string,slot:EquipmentSlot){
 const id=state.equipment.equipped[heroId]?.[slot]
 return state.equipment.items.find(i=>i.id===id)
}
export function equipmentOwner(state:SaveState,id:string){
 return Object.entries(state.equipment.equipped).find(([,slots])=>Object.values(slots).includes(id))?.[0]
}
const statKey={weapon:'attack',armor:'defense',shield:'hp',booster:'attackSpeed'} as const
export function equipmentStats(stats:HeroStats,state:SaveState,heroId:string,config:EconomyConfig=economyConfig):HeroStats{
 const faction=heroDefinition(heroId,config)?.faction
 const result={...stats}
 if(faction)for(const slot of equipmentSlots){
   const item=equippedItem(state,heroId,slot)
   if(item){const key=statKey[slot];result[key]*=1+equipmentBonus(item,faction,config)}
 }
 return result
}
export function equipmentSpeedBonus(state:SaveState,heroId:string,config:EconomyConfig=economyConfig){
 const item=equippedItem(state,heroId,'booster'),faction=heroDefinition(heroId,config)?.faction
 return item&&faction?equipmentBonus(item,faction,config):0
}
export function equipmentWeights(chapter:number,config:EconomyConfig=economyConfig){
 const c=config.equipment,band=[...c.rarityBands].reverse().find(b=>chapter>=b.chapter)??c.rarityBands[0]!
 const weights=[...band.weights]
 if(chapter>=30){const delta=Math.min(c.mythicMax-weights[4]!,c.mythicStep*(chapter-30),weights[0]!-c.commonMin);weights[0]!-=delta;weights[4]!+=delta}
 else if(chapter>=15){const delta=c.legendaryStep*(chapter-15);weights[0]!-=delta;weights[3]!+=delta}
 return weights
}
function draw(e:EquipmentState){const r=next(e.rng);e.rng=r.nextState;return r.value}
export function rollEquipment(e:EquipmentState,chapter:number,min:EquipmentRarity='common',config:EconomyConfig=economyConfig):EquipmentItem{
 const weights=equipmentWeights(chapter,config)
 let p=draw(e)*100,index=0
 for(;index<4;index++){p-=weights[index]!;if(p<0)break}
 const rarity=equipmentRarities[Math.max(index,equipmentRarities.indexOf(min))]!
 const slot=equipmentSlots[Math.floor(draw(e)*equipmentSlots.length)]!
 const item:EquipmentItem={id:'eq-'+(++e.serial),slot,rarity,level:0,tier:0,investedXp:0}
 if(rarity==='legendary'||rarity==='mythic')item.faction=equipmentFactions[Math.floor(draw(e)*4)]!
 return item
}
export function equipmentLevelCap(item:Pick<EquipmentItem,'rarity'>,config:EconomyConfig=economyConfig){
 return config.equipment.maxLevels[item.rarity]
}
export function equipmentUpgradeCost(item:EquipmentItem,config:EconomyConfig=economyConfig){
 const c=config.equipment,factor=c.upgradeFactors[item.rarity]
 if(item.level>=equipmentLevelCap(item,config))return null
 return {equipXp:Math.ceil(c.xpBase*c.xpGrowth**item.level*factor),credits:Math.ceil(c.creditBase*c.creditGrowth**item.level*factor)}
}
export function salvageValue(item:EquipmentItem,config:EconomyConfig=economyConfig){
 return config.equipment.salvage[item.rarity]+Math.floor(item.investedXp*config.equipment.refund)
}
export function migrateEquipment(e:LegacyEquipmentState):EquipmentState{
 // Preserve the actual v12 prices even when the live curve changes again.
 const legacySpend=(levels:number)=>Array.from({length:levels},(_,n)=>Math.ceil(100*1.35**n)).reduce((sum,xp)=>sum+xp,0)
 const migrateItem=(item:LegacyEquipmentItem):EquipmentItem=>{
   const level=Math.min(item.level,equipmentLevelCap(item))
   return {...item,level,tier:0,investedXp:legacySpend(level)}
 }
 const items=e.items.map(migrateItem)
 const refund=e.items.reduce((sum,item,i)=>sum+legacySpend(item.level)-items[i]!.investedXp,0)
 const migrateDrop=(drop:LegacyEquipmentState['lastDrops'][number])=>({...drop,item:migrateItem(drop.item)})
 return {...e,items,equipXp:e.equipXp+refund,lastDrops:e.lastDrops.map(migrateDrop),battleDrops:e.battleDrops.map(migrateDrop)}
}
export function equipmentCanEquip(item:EquipmentItem,heroId:string){
 return !item.boundHeroId||item.boundHeroId===heroId
}
export function equipmentRefinement(state:SaveState,item:EquipmentItem,config:EconomyConfig=economyConfig){
 const c=config.equipment.refinement,chapter=c.chapters[item.tier]
 if(item.rarity!=='mythic'||chapter===undefined||state.maxReachedChapter<=chapter)return null
 return {tier:item.tier+1,equipXp:c.xpBase*c.costGrowth**item.tier,needsOwner:item.tier===2&&!equipmentOwner(state,item.id)}
}
export function equipmentSacrifices(state:SaveState,item:EquipmentItem){
 return state.equipment.items.filter(i=>i.id!==item.id&&i.rarity==='mythic'&&i.slot===item.slot&&!equipmentOwner(state,i.id))
}
export function addDrop(state:SaveState,item:EquipmentItem,config:EconomyConfig){
 const e=state.equipment
 // Preserve valuable drops by recycling an unused, unupgraded common first.
 // If no such slot can be freed, salvage the incoming drop and report it.
 if(e.items.length>=config.equipment.maxItems&&item.rarity!=='common'){
   const spare=e.items.find(i=>i.rarity==='common'&&i.level===0&&!equipmentOwner(state,i.id))
   if(spare){const equipXp=salvageValue(spare,config);e.equipXp+=equipXp;e.items=e.items.filter(i=>i.id!==spare.id);e.lastDrops.push({item:{...spare},salvaged:true,equipXp})}
 }
 const salvaged=e.items.length>=config.equipment.maxItems,equipXp=salvaged?salvageValue(item,config):0
 if(salvaged)e.equipXp+=equipXp
 else e.items.push(item)
 e.lastDrops.push({item:{...item},salvaged,equipXp})
}
export function campaignEquipment(state:SaveState,chapter:number,stage:number,config:EconomyConfig,day?:GameDay){
 if(stage%5!==0&&draw(state.equipment)>=Math.min(1,config.equipment.normalChance*activeSeason(day,config).normalDropMultiplier))return
 addDrop(state,rollEquipment(state.equipment,chapter,stage===20?(chapter>=config.equipment.chapterLegendary?'legendary':'epic'):'common',config),config)
}
export function collectEquipment(state:SaveState,config:EconomyConfig){
 const e=state.equipment,count=Math.floor((e.afkHours+1e-9)/config.equipment.afkHours)
 e.afkHours=Math.max(0,e.afkHours-count*config.equipment.afkHours)
 for(let n=0;n<count;n++)addDrop(state,rollEquipment(e,state.maxReachedChapter,'common',config),config)
}
function removeAssignment(state:SaveState,id:string){
 for(const slots of Object.values(state.equipment.equipped))for(const slot of equipmentSlots)if(slots[slot]===id)delete slots[slot]
}
function equip(state:SaveState,heroId:string,item:EquipmentItem){
 removeAssignment(state,item.id)
 const e=state.equipment
 e.equipped[heroId]={...e.equipped[heroId],[item.slot]:item.id}
}
// Exact maximum-weight matching for at most five active heroes per slot.
// DP over squad masks; each item can be assigned once. Preserve reserve gear
// unless the selected squad actually takes it.
export function equipBestSquad(state:SaveState,config:EconomyConfig){
 const heroes=state.squad.flatMap(id=>{
   if(!id||!state.heroes[id])return []
   const def=heroDefinition(id,config)
   if(!def)return []
   const stats=heroStats(def,{...state.heroes[id],level:effectiveHeroLevel(state,id)},config)
   return [{id,faction:def.faction,stats}]
 })
 for(const slot of equipmentSlots){
   const weights=heroes.map(({stats})=>slot==='armor'?stats.defense*1.5:slot==='shield'?stats.hp/10:stats.attack*2)
   type Plan={score:number;items:EquipmentItem[];indices:number[]}
   const dp=new Map<number,Plan>([[0,{score:0,items:[],indices:[]}]])
   for(const item of state.equipment.items.filter(i=>i.slot===slot)){
     const scores=heroes.map(({id,faction},i)=>equipmentCanEquip(item,id)?weights[i]!*equipmentBonus(item,faction,config):undefined)
     for(const [mask,plan] of [...dp]){
       for(let i=0;i<heroes.length;i++){
         const value=scores[i]
         if(mask&(1<<i)||value===undefined)continue
         const score=plan.score+value
         const key=mask|(1<<i)
         if(score>(dp.get(key)?.score??-1))dp.set(key,{score,items:[...plan.items,item],indices:[...plan.indices,i]})
       }
     }
   }
   const best=[...dp.values()].sort((a,b)=>b.score-a.score)[0]!
   for(const {id} of heroes)delete state.equipment.equipped[id]?.[slot]
   best.items.forEach((item,i)=>equip(state,heroes[best.indices[i]!]!.id,item))
 }
}
// A personal auto-equip never borrows gear from another heroine.
export function equipBestHero(state:SaveState,heroId:string,config:EconomyConfig){
 const def=heroDefinition(heroId,config)
 if(!def||!Object.hasOwn(state.heroes,heroId))return false
 for(const slot of equipmentSlots){
   let best=equippedItem(state,heroId,slot),score=best?equipmentBonus(best,def.faction,config):0
   for(const item of state.equipment.items){
     if(item.slot!==slot||!equipmentCanEquip(item,heroId)||equipmentOwner(state,item.id))continue
     const gain=equipmentBonus(item,def.faction,config)
     if(gain>score){best=item;score=gain}
   }
   if(best&&best.id!==equippedItem(state,heroId,slot)?.id)equip(state,heroId,best)
 }
 return true
}
export function applyEquipmentAction(state:SaveState,cmd:EquipmentAction,config:EconomyConfig):'INVALID_COMMAND'|'INSUFFICIENT_RESOURCES'|'MAX_LEVEL'|undefined{
 const e=state.equipment
 if(cmd.type==='equip-best-hero')return equipBestHero(state,cmd.heroId,config)?undefined:'INVALID_COMMAND'
 if(cmd.type==='equip-best-squad'){equipBestSquad(state,config);return}
 if(cmd.type==='unequip'){
   if(!Object.hasOwn(state.heroes,cmd.heroId)||!equipmentSlots.includes(cmd.slot)||!e.equipped[cmd.heroId]?.[cmd.slot])return 'INVALID_COMMAND'
   delete e.equipped[cmd.heroId]![cmd.slot];return
 }
 if(cmd.type==='dismantle'){
   const ids=new Set(cmd.ids)
   if(!ids.size||ids.size!==cmd.ids.length||cmd.ids.some(id=>!e.items.some(i=>i.id===id)||equipmentOwner(state,id)))return 'INVALID_COMMAND'
   const xp=e.items.filter(i=>ids.has(i.id)).reduce((n,i)=>n+salvageValue(i,config),0)
   if(!Number.isSafeInteger(e.equipXp+xp))return 'INVALID_COMMAND'
   e.equipXp+=xp;e.items=e.items.filter(i=>!ids.has(i.id));return
 }
 const item=e.items.find(i=>i.id===cmd.itemId)
 if(!item)return 'INVALID_COMMAND'
 if(cmd.type==='equip'){
   if(!Object.hasOwn(state.heroes,cmd.heroId)||!heroDefinition(cmd.heroId,config)||!equipmentCanEquip(item,cmd.heroId))return 'INVALID_COMMAND'
   equip(state,cmd.heroId,item);return
 }
 if(cmd.type==='refine-equipment'){
   const refinement=equipmentRefinement(state,item,config)
   if(!refinement||refinement.tier!==cmd.targetTier||refinement.needsOwner||item.level!==equipmentLevelCap(item,config)
      ||!equipmentSacrifices(state,item).some(i=>i.id===cmd.sacrificeId))return 'INVALID_COMMAND'
   if(e.equipXp<refinement.equipXp)return 'INSUFFICIENT_RESOURCES'
   e.items=e.items.filter(i=>i.id!==cmd.sacrificeId)
   e.equipXp-=refinement.equipXp
   item.investedXp+=refinement.equipXp
   item.tier=refinement.tier
   if(item.tier===3)item.boundHeroId=equipmentOwner(state,item.id)!
   return
 }
 const cost=equipmentUpgradeCost(item,config)
 if(!cost)return 'MAX_LEVEL'
 if(e.equipXp<cost.equipXp||state.balances.credits<cost.credits)return 'INSUFFICIENT_RESOURCES'
 e.equipXp-=cost.equipXp;state.balances.credits-=cost.credits;item.investedXp+=cost.equipXp;item.level++
}
