<script setup lang="ts">
import { formatInteger } from '../format-number'
import type { EquipmentDrop } from '../../meta'
import { rarityNames,slotNames } from './equipment-ui'
import EquipmentIcon from './EquipmentIcon.vue'
defineProps<{drops:EquipmentDrop[];revealDelayMs?:number}>()
</script>
<template>
  <div v-if="drops.length" class="equip-rewards">
    <div v-for="(drop,index) in drops" :key="drop.item.id" class="equip-row" :class="{'equip-reveal':revealDelayMs!==undefined}" :style="revealDelayMs===undefined?undefined:{'--drop-delay':(revealDelayMs+index*90)+'ms'}">
      <EquipmentIcon :item="drop.item" />
      <div>{{ slotNames[drop.item.slot] }} · {{ rarityNames[drop.item.rarity] }}<p v-if="drop.salvaged">Хранилище заполнено: разобрано +{{ formatInteger(drop.equipXp) }} опыта</p></div>
    </div>
  </div>
</template>
<style scoped>
.equip-reveal {animation:equip-appear .25s both;animation-delay:var(--drop-delay)}
@keyframes equip-appear {from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){.equip-reveal {animation:none}}
</style>
