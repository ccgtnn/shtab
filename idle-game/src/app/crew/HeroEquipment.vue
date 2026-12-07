<script setup lang="ts">
import { formatInteger } from '../format-number'
import { computed,ref } from 'vue'
import { equipmentSlots,equipmentCanEquip,equipmentBonus,equippedItem,equipmentOwner,equipmentUpgradeCost,heroDefinition,type EquipmentSlot,type EquipmentItem,type SaveState,type EconomyConfig,type Command } from '../../meta'
import { equipmentArt,slotNames,statNames,rarityNames,percent } from './equipment-ui'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
import EquipmentIcon from './EquipmentIcon.vue'
import EquipmentRefinement from './EquipmentRefinement.vue'
const props=defineProps<{heroId:string;state:SaveState;config:EconomyConfig;busy:boolean;dispatch:(cmd:Command)=>Promise<boolean>}>()
const slot=ref<EquipmentSlot|null>(null)
const faction=computed(()=>heroDefinition(props.heroId,props.config)!.faction)
const bonus=(item:EquipmentItem)=>equipmentBonus(item,faction.value,props.config)
const current=computed(()=>slot.value?equippedItem(props.state,props.heroId,slot.value):undefined)
const items=computed(()=>props.state.equipment.items.filter(i=>i.slot===slot.value).sort((a,b)=>bonus(b)-bonus(a)||a.id.localeCompare(b.id)))
const cost=(item:EquipmentItem)=>equipmentUpgradeCost(item,props.config)
const owner=(id:string)=>equipmentOwner(props.state,id)
</script>
<template>
<article class="ship-placeholder equip-panel">
<p class="equip-xp"><CurrencyIcon currency="heroXp" />Опыт экипировки: {{ formatInteger(state.equipment.equipXp) }}</p>
<div class="equip-slots">
<button v-for="s in equipmentSlots" :key="s" class="equip-slot" :aria-label="slotNames[s]+(equippedItem(state,heroId,s)?', +'+equippedItem(state,heroId,s)!.level:', пусто')" :aria-pressed="slot===s" @click="slot=s">
<EquipmentIcon v-if="equippedItem(state,heroId,s)" :item="equippedItem(state,heroId,s)!" :config="config" />
<span v-else class="equip-icon"><img class="equip-empty" :src="equipmentArt({slot:s,rarity:'common'})" alt="" width="92" height="92"></span>
</button></div>
<button class="ship-button" :disabled="busy" @click="dispatch({type:'equip-best-hero',heroId})">Надеть лучшее</button>
<section v-if="slot">
<h4>{{ slotNames[slot] }}<span v-if="current"> · {{ statNames[slot] }} +{{ percent(bonus(current)) }}</span></h4>
<p v-if="!items.length">Нет подходящих вещей.</p>
<div v-for="item in items" :key="item.id" class="equip-row">
<EquipmentIcon :item="item" :config="config" /><div class="equip-info"><strong>{{ rarityNames[item.rarity] }}</strong>
<span>{{ statNames[item.slot] }} +{{ percent(bonus(item)) }} <span v-if="current?.id!==item.id">{{ bonus(item)>(current?bonus(current):0)?'↑':bonus(item)<(current?bonus(current):0)?'↓':'=' }}</span></span>
<small v-if="item.boundHeroId">🔒 {{ heroDefinition(item.boundHeroId,config)?.name }}</small>
<small v-if="owner(item.id)">На {{ heroDefinition(owner(item.id)!,config)?.name }}</small>
<button v-if="current?.id===item.id" class="ship-button" :disabled="busy" @click="dispatch({type:'unequip',heroId,slot:item.slot})">Снять</button>
<button v-else class="ship-button" :disabled="busy||!equipmentCanEquip(item,heroId)" @click="dispatch({type:'equip',heroId,itemId:item.id})">Надеть</button>
<button v-if="cost(item)" class="ship-button" :disabled="busy||state.equipment.equipXp<cost(item)!.equipXp||state.balances.credits<cost(item)!.credits" @click="dispatch({type:'upgrade-equipment',itemId:item.id})">Улучшить · {{ formatInteger(cost(item)!.equipXp) }} опыта / {{ formatInteger(cost(item)!.credits) }} К</button><EquipmentRefinement :item="item" :state="state" :config="config" :busy="busy" :dispatch="dispatch" />
</div></div></section>
</article>
</template>
