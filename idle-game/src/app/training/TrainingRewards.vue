<script setup lang="ts">
import type { Amounts,Currency } from '../../meta'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
defineProps<{reward:Amounts}>()
const currencies:Currency[]=['credits','heroXp','essence','crystals']
const labels:Record<Currency,string>={credits:'Кредиты',heroXp:'Опыт',essence:'Эссенция',crystals:'Кристаллы'}
</script>
<template>
  <div class="training-rewards" aria-label="Награда">
    <span v-for="currency in currencies" :key="currency" :aria-label="labels[currency]">
      <CurrencyIcon :currency="currency" />{{ reward[currency].toLocaleString('ru-RU',{maximumFractionDigits:2}) }}
    </span>
  </div>
</template>
