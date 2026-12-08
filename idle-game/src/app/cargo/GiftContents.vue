<script setup lang="ts">
import { currencies,itemDefinition } from '../../meta'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
import { artUrl } from '../ship/layout'
import { formatInteger } from '../format-number'
import { equipmentArt,rarityNames,slotNames } from '../crew/equipment-ui'
import { factions } from '../crew/crew-model'
import type { GiftContents } from './gifts'
defineProps<{contents:GiftContents}>()
const names={credits:'Кредиты',heroXp:'Опыт',essence:'Эссенция',crystals:'Кристаллы'}
</script>
<template>
 <div class="gift-contents">
  <template v-for="currency in currencies" :key="currency"><span v-if="contents.resources[currency]>0" :aria-label="names[currency]+': '+formatInteger(contents.resources[currency])"><CurrencyIcon :currency="currency" />{{ formatInteger(contents.resources[currency]) }}</span></template>
  <span v-for="(count,id) in contents.items" :key="id"><img :src="artUrl(itemDefinition(id)?.icon??'season-gift')" alt="">{{ itemDefinition(id)?.name??id }} ×{{ formatInteger(count) }}</span>
  <span v-for="(item,index) in contents.equipment" :key="index" class="gift-gear"><img :src="equipmentArt(item)" alt="">{{ rarityNames[item.rarity] }} · {{ slotNames[item.slot] }}{{ item.faction?' · '+factions[item.faction]:'' }} ×{{ formatInteger(item.count) }}</span>
 </div>
</template>
<style scoped>
.gift-contents {display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:12px;text-align:left}
.gift-contents span {display:inline-flex;align-items:center;gap:4px;min-width:0;overflow-wrap:anywhere}
.gift-contents img {width:22px;height:22px;object-fit:contain;flex:none}
.gift-gear {flex-basis:100%}
</style>
