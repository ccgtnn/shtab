<script setup lang="ts">
import { computed } from 'vue'
import { applyCommand,economyConfig,type SaveState } from '../../meta'
import type { GameFeed } from '../../infra'
const props=defineProps<{feed:GameFeed|null;state:SaveState|null}>()
const columns=computed(()=>props.feed?[{label:'Вчера',day:props.feed.yesterday},{label:'Сегодня',day:props.feed.today}].map(column=>{
 const result=props.state&&applyCommand(props.state,{type:'CLAIM_SHTAB_DAY',day:column.day.day,feedDay:column.day,serverToday:props.feed!.today.day,claimed:[]},props.state.lastSeenNowMs)
 return {...column,claimed:!!result&&result.ok&&result.value.claims.length===0}
}):[])
const mark=(done:boolean)=>done?'✓':'—'
</script>
<template>
 <h2>Из Штаба: вчера и сегодня</h2>
 <div v-if="feed" class="shtab-columns">
  <section v-for="column in columns" :key="column.day.day" :class="{claimed:column.claimed}">
   <h3>{{ column.label }}</h3><small v-if="column.claimed">забрано</small>
   <dl class="ship-feed">
    <dt>Сон</dt><dd>{{ mark(column.day.sleep_logged) }}</dd>
    <dt>Отбой</dt><dd>{{ mark(column.day.bed_before_target) }}</dd>
    <dt>Штанга</dt><dd>{{ mark(column.day.workout_done) }}</dd>
    <dt>Рекорд</dt><dd>{{ mark(column.day.workout_is_pr) }}</dd>
    <dt>Привычки</dt><dd>{{ column.day.habits_done }}/{{ column.day.habits_total }} · {{ column.day.habits_points_done }} из {{ column.day.habits_points_total }} очков</dd>
    <dt>Дело дня</dt><dd>{{ mark(column.day.main_task_done) }}</dd>
   </dl>
   <p v-if="column.day.sleep_logged&&column.day.bed_before_target" class="ideal-sleep">Идеальный сон +{{ economyConfig.idealSleep.crystals }} 💎</p>
  </section>
 </div>
 <p v-else>Сводка пока недоступна.</p>
</template>
<style scoped>
.shtab-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ideal-sleep{margin:.4rem 0 0;color:var(--ship-accent);font-size:.8rem}
.claimed{opacity:.6}
.ship-feed{display:grid;grid-template-columns:1fr;gap:4px}
dd{margin:0 0 6px;overflow-wrap:anywhere}
</style>
