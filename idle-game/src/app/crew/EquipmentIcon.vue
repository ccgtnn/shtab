<script setup lang="ts">
import type { EquipmentItem } from '../../meta'
import { equipmentArt,rarityNames,slotNames } from './equipment-ui'
import { artUrl } from '../ship/layout'
import './equipment.css'
defineProps<{item:EquipmentItem}>()
</script>
<template><span class="equip-icon" :class="'equip-'+item.rarity" :title="rarityNames[item.rarity]+' '+slotNames[item.slot]"><img :src="equipmentArt(item)" alt="" width="64" height="64"><img v-if="item.faction" class="equip-faction" :src="artUrl('faction-'+item.faction)" :alt="item.faction"><small>+{{ item.level }}</small></span></template>
