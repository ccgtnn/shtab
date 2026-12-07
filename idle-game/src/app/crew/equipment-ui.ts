import { formatDecimal } from '../format-number'
import type { EquipmentItem,EquipmentSlot,EquipmentRarity } from '../../meta'
import { artUrl } from '../ship/layout'
export const slotNames:Record<EquipmentSlot,string>={weapon:'Оружие',armor:'Броня',shield:'Щит',booster:'Ускоритель'}
export const statNames:Record<EquipmentSlot,string>={weapon:'Атака',armor:'Защита',shield:'HP',booster:'Скорость атаки'}
export const rarityNames:Record<EquipmentRarity,string>={common:'Обычная',rare:'Редкая',epic:'Эпическая',legendary:'Легендарная',mythic:'Мифическая'}
export function equipmentArt(item:Pick<EquipmentItem,'slot'|'rarity'>){return artUrl('equip-'+item.slot+(item.rarity==='legendary'||item.rarity==='mythic'?'-'+item.rarity:''))}
export const percent=(n:number)=>formatDecimal(n*100)+'%'
