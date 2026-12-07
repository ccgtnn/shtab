<script setup lang="ts">
import { formatInteger } from '../format-number'
import { ref,watch,onBeforeUnmount } from 'vue'
import type { Currency, Amounts } from '../../meta'
import CurrencyIcon from './CurrencyIcon.vue'
const props=defineProps<{balances:Amounts}>()
const items:{id:Currency;label:string;hint:string}[]=[
  {id:'credits',label:'Кредиты',hint:'Кредиты — улучшение отсеков. Награды за тренировки, дела Штаба и AFK.'},
  {id:'heroXp',label:'Опыт',hint:'Опыт героя — ресурс развития. Награды за тренировки, дела Штаба и AFK.'},
  {id:'crystals',label:'Кристаллы',hint:'Кристаллы — отдельная валюта. Награды за тренировку дня и дела Штаба.'},
  {id:'essence',label:'Эссенция',hint:'Эссенция — ресурс для особых уровней отсеков. Награды за тренировки, дела Штаба и AFK.'},
]
const selected=ref<Currency|null>(null)
function toggle(id:Currency){selected.value=selected.value===id?null:id}
const deltas=ref<Partial<Record<Currency,{amount:number;key:number}>>>({})
const timers=new Map<Currency,ReturnType<typeof globalThis.setTimeout>>()
let serial=0
watch(()=>items.map(item=>props.balances[item.id]),(next,previous)=>{
  items.forEach(({id},index)=>{
    const amount=next[index]!-previous[index]!
    if(!amount)return
    const prior=timers.get(id)
    if(prior!==undefined)globalThis.clearTimeout(prior)
    deltas.value[id]={amount,key:++serial}
    timers.set(id,globalThis.setTimeout(()=>{delete deltas.value[id];timers.delete(id)},600))
  })
})
onBeforeUnmount(()=>{for(const timer of timers.values())globalThis.clearTimeout(timer);timers.clear()})
</script>
<template>
  <section class="currency-bar" aria-label="Валюты">
    <button v-for="item in items" :key="item.id" type="button" class="currency-value" :aria-label="item.label+': '+balances[item.id]" :aria-expanded="selected===item.id" @click="toggle(item.id)">
      <CurrencyIcon :currency="item.id" /><strong>{{ formatInteger(balances[item.id]) }}</strong>
      <span v-if="deltas[item.id]" :key="deltas[item.id]!.key" class="currency-delta" :class="{negative:deltas[item.id]!.amount<0}" aria-hidden="true">{{ deltas[item.id]!.amount>0?'+':'' }}{{ formatInteger(deltas[item.id]!.amount) }}</span>
    </button>
    <p v-if="selected" class="currency-hint ship-small" role="status">{{ formatInteger(balances[selected]) }} · {{ items.find(i=>i.id===selected)?.hint }}</p>
  </section>
</template>
