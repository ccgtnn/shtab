<script setup lang="ts">
import { ref } from 'vue'
import type { Currency, Amounts } from '../../meta'
import CurrencyIcon from './CurrencyIcon.vue'
defineProps<{balances:Amounts}>()
const items:{id:Currency;label:string;hint:string}[]=[
  {id:'credits',label:'Кредиты',hint:'Кредиты — улучшение отсеков. Награды за тренировки, дела Штаба и AFK.'},
  {id:'heroXp',label:'Опыт',hint:'Опыт героя — ресурс развития. Награды за тренировки, дела Штаба и AFK.'},
  {id:'crystals',label:'Кристаллы',hint:'Кристаллы — отдельная валюта. Награды за тренировку дня и дела Штаба.'},
  {id:'essence',label:'Эссенция',hint:'Эссенция — ресурс для особых уровней отсеков. Награды за тренировки, дела Штаба и AFK.'},
]
const selected=ref<Currency|null>(null)
function toggle(id:Currency){selected.value=selected.value===id?null:id}
</script>
<template>
  <section class="currency-bar" aria-label="Валюты">
    <button v-for="item in items" :key="item.id" type="button" class="currency-value" :aria-label="item.label+': '+balances[item.id]" :aria-expanded="selected===item.id" @click="toggle(item.id)">
      <CurrencyIcon :currency="item.id" /><strong>{{ balances[item.id].toLocaleString('ru-RU') }}</strong>
    </button>
    <p v-if="selected" class="currency-hint ship-small" role="status">{{ items.find(i=>i.id===selected)?.hint }}</p>
  </section>
</template>
