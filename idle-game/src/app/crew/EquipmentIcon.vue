<script setup lang="ts">
import { equipmentLevelCap,heroDefinition,type EquipmentItem,type EconomyConfig } from '../../meta'
import { equipmentArt,rarityNames,slotNames } from './equipment-ui'
import { artUrl } from '../ship/layout'
import './equipment.css'
defineProps<{item:EquipmentItem;config?:EconomyConfig}>()
</script>

<template>
  <span class="equip-icon" :class="'equip-'+item.rarity" :title="rarityNames[item.rarity]+' '+slotNames[item.slot]">
    <img :src="equipmentArt(item)" alt="" width="64" height="64">
    <img v-if="item.faction" class="equip-faction" :src="artUrl('faction-'+item.faction)" :alt="item.faction">
    <span v-if="item.tier" class="equip-tier" :aria-label="'Тир '+item.tier">{{ '★'.repeat(item.tier) }}</span>
    <span v-if="item.boundHeroId" class="equip-lock" role="img" :aria-label="'Привязано: '+heroDefinition(item.boundHeroId,config)?.name" :title="'Привязано: '+heroDefinition(item.boundHeroId,config)?.name">🔒</span>
    <small>+{{ item.level }}/+{{ equipmentLevelCap(item,config) }}</small>
  </span>
</template>
