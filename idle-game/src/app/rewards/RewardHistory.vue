<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { RewardLogEntry } from '../../meta'
import { currencies } from '../../meta'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
import ScreenHeader from '../ScreenHeader.vue'
import { formatInteger } from '../format-number'
import { historyDays, historyDayTitle, rewardTitle, rewardItemTitle, rewardFactTitle, type RewardFilter } from './reward-history'
const props=defineProps<{log:RewardLogEntry[];today:string}>()
defineEmits<{back:[]}>()
const filter=ref<RewardFilter>('all'),limit=ref(7)
const days=computed(()=>historyDays(props.log,filter.value))
watch(filter,()=>{limit.value=7})
const currencyNames={credits:'Кредиты',heroXp:'Опыт',essence:'Эссенция',crystals:'Кристаллы'}
const time=(ms:number)=>new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Yekaterinburg'}).format(ms)
</script>
<template>
 <ScreenHeader title="История наград" @back="$emit('back')" />
 <nav class="reward-filters" aria-label="Источники наград"><button v-for="tab in ([['all','Всё'],['life','Жизнь'],['game','Игра']] as const)" :key="tab[0]" class="ship-button" :aria-pressed="filter===tab[0]" @click="filter=tab[0]">{{ tab[1] }}</button></nav>
 <div class="reward-history">
  <p v-if="!days.length">Здесь появятся твои награды</p>
  <section v-for="group in days.slice(0,limit)" :key="group.day" class="reward-day">
   <header><h2>{{ historyDayTitle(group.day,today) }}</h2><strong class="crystals">{{ formatInteger(group.crystals) }} <CurrencyIcon currency="crystals" /></strong></header>
   <article v-for="row in group.rows" :key="row.source+':'+row.factDay" class="reward-row">
    <div><h3>{{ rewardTitle(row.source) }}<span v-if="row.count>1"> ×{{ row.count }}</span></h3><small>{{ time(row.lastAtMs) }}<template v-if="rewardFactTitle(row)"> · {{ rewardFactTitle(row) }}</template></small><p v-for="item in row.items" :key="item.kind+item.id" class="reward-item">{{ rewardItemTitle(item) }}<span v-if="item.count>1"> ×{{ item.count }}</span></p></div>
    <div class="reward-amounts"><span v-for="currency in currencies.filter(currency=>row.amounts[currency]>0)" :key="currency" :aria-label="currencyNames[currency]+': '+formatInteger(row.amounts[currency])" :class="{crystals:currency==='crystals'}"><CurrencyIcon :currency="currency" /> {{ formatInteger(row.amounts[currency]) }}</span></div>
   </article>
  </section>
  <button v-if="days.length>limit" class="ship-button" @click="limit+=7">Показать ещё</button>
  <p class="retention">Хранится 30 дней</p>
 </div>
</template>
<style scoped>
.reward-filters {display:flex;gap:8px;}.reward-filters button {flex:1;min-height:44px;}.reward-filters [aria-pressed=true] {box-shadow:inset 0 0 0 1px var(--ship-accent);}
.reward-history {padding-bottom:16px;}
.reward-day {margin-bottom:20px;}.reward-day header {display:flex;justify-content:space-between;align-items:center;gap:8px;}.reward-day h2 {font-size:1rem;margin:8px 0;}
.reward-row {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;border-bottom:1px solid #8aa2bb30;padding:12px 0;}.reward-row h3 {font-size:.9rem;margin:0;font-weight:500;overflow-wrap:anywhere;}
small,.reward-item,.retention {color:#9dadc4;font-size:.75rem;}.reward-item {margin:4px 0;}.reward-amounts {display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:.75rem;}
.reward-amounts span,.reward-day header strong {display:flex;align-items:center;gap:4px;}.crystals {font-size:.95rem;color:var(--ship-accent);}.reward-amounts .crystals {order:-1;}svg,img {width:16px;height:16px;}.retention {margin-top:20px;}
</style>
