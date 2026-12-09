<script setup lang="ts">
import { computed,ref } from 'vue'
import { economyConfig,type SaveState } from '../../meta'
import type { GameFeed } from '../../infra'
import { activityStatus,dayClaimed,summaryRows } from './shtab-summary'
import RewardsInfo from './RewardsInfo.vue'
defineEmits<{history:[]}>()
const props=defineProps<{feed:GameFeed|null;state:SaveState|null}>()
const info=ref(false)
const week=computed(()=>props.feed?.today.sleep_week)
const nextBonus=computed(()=>economyConfig.sleepWeek.find(b=>b.nights>(week.value??0)))
const columns=computed(()=>props.feed?[
 {label:'Вчера',day:props.feed.yesterday,today:false},
 {label:'Сегодня',day:props.feed.today,today:true},
].map(col=>({...col,claimed:dayClaimed(props.state,props.feed!,col.day)})):[])
</script>
<template>
 <header class="summary-heading"><h2>Из Штаба</h2><div class="summary-actions"><button class="ship-button" aria-label="История наград" @click="$emit('history')">◷</button><button class="ship-button" aria-label="За что награды" @click="info=true">ⓘ</button></div></header>
 <table v-if="feed" class="shtab-table">
  <thead><tr><th scope="col">Дела</th><th v-for="column in columns" :key="column.label" scope="col">{{ column.label }}<small v-if="column.claimed">Забрано</small></th></tr></thead>
  <tbody><tr v-for="row in summaryRows" :key="row.id">
   <th scope="row">{{ row.label }}</th>
   <td v-for="column in columns" :key="column.label">
    <span class="activity-status" :aria-label="row.label+', '+column.label.toLowerCase()+': '+activityStatus(column.day,column.today,row.id,column.claimed,feed.today.day).label">
     <span class="activity-dot" :class="activityStatus(column.day,column.today,row.id,column.claimed,feed.today.day).color" aria-hidden="true"></span>
     <span v-if="row.id==='pushups'||row.id==='squats'">{{ column.day[row.id] ?? 0 }}</span>
     <span v-if="row.id==='tasks'">{{ Math.min(column.day.task_weight_done ?? 0,economyConfig.tasks.dailyWeightCap) }}/{{ economyConfig.tasks.dailyWeightCap }}</span>
     <span v-if="row.id==='habits'">{{ column.day.habits_done }}/{{ column.day.habits_total }}</span>
    </span>
   </td>
  </tr></tbody>
 </table>
 <p v-else>Сводка пока недоступна.</p>
 <p v-if="week!==undefined" class="sleep-week-summary">Сон на неделе: {{ week }} из 7<span v-if="nextBonus"> · до бонуса {{ nextBonus.nights-week }}</span></p>
 <RewardsInfo :settings="feed?.settings" v-if="info" @close="info=false" />
</template>
<style scoped>
.sleep-week-summary{font-size:.8rem;color:var(--ship-text);margin:8px 0;line-height:1.4}
.summary-heading{display:flex;justify-content:space-between;align-items:center}.summary-heading h2{margin:0;font-size:1rem}
.summary-actions{display:flex;gap:4px}.summary-heading button{min-width:44px;min-height:44px;font-size:1.7rem;background:transparent}
.shtab-table{width:100%;border-collapse:collapse;text-align:left;font-size:.85rem;table-layout:fixed}
.shtab-table th,.shtab-table td{padding:6px 4px;border-bottom:1px solid #8aa2bb20}
.shtab-table th:first-child{width:42%;font-weight:500}.shtab-table td,.shtab-table thead th:not(:first-child){text-align:center}
.shtab-table small{display:block;font-size:.65rem;font-weight:400;color:var(--ship-accent)}
.activity-status{display:inline-flex;align-items:center;gap:5px}.activity-dot{display:inline-block;width:9px;height:9px;border-radius:50%}
.yellow{background:#f0c65a}.green{background:#74d6a4}.red{background:#ee7a86}.gray{background:#758091}
</style>
