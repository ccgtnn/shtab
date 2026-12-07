<script setup lang="ts">
import type { EquipmentDrop } from '../../meta'
import { rarityNames,slotNames } from './equipment-ui'
import EquipmentIcon from './EquipmentIcon.vue'
defineProps<{drops:EquipmentDrop[]}>()
</script>
<template><div v-if="drops.length" class="equip-rewards"><div v-for="drop in drops" :key="drop.item.id" class="equip-row"><EquipmentIcon :item="drop.item" /><div>{{ slotNames[drop.item.slot] }} · {{ rarityNames[drop.item.rarity] }}<p v-if="drop.salvaged">Хранилище заполнено: разобрано +{{ drop.equipXp }} опыта</p></div></div></div></template>
