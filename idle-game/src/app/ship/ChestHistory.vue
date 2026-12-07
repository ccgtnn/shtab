<script setup lang="ts">
import { computed } from 'vue'
import { economyConfig,heroDefinition,type SaveState } from '../../meta'
defineEmits<{close:[]}>()
const props=defineProps<{state:SaveState}>()
const labels={barbell:'Штанга',ideal_sleep:'Идеальный сон',main_task:'⭐ задача'}
const days=computed(()=>{
 const entries=[
  ...Object.entries(props.state.chest.log).flatMap(([day,kinds])=>kinds.map(kind=>({day,text:labels[kind]+' +'+economyConfig.chest.points[kind]}))),
  ...props.state.chest.history.map(e=>({day:e.day,text:'Открыт сундук −'+e.points+' · Выбрана: '+(heroDefinition(e.heroId)?.name??e.heroId)})),
 ]
 return [...new Set(entries.map(e=>e.day))].sort().reverse().map(day=>({day,events:entries.filter(e=>e.day===day).reverse()}))
})
const total=computed(()=>Object.values(props.state.chest.log).flat().reduce((sum,kind)=>sum+economyConfig.chest.points[kind],0))
const date=(day:string)=>day.slice(8)+'.'+day.slice(5,7)
</script>
<template>
 <div class="chest-backdrop" @click.self="$emit('close')" @keydown.esc="$emit('close')">
  <section class="ship-placeholder chest-history" role="dialog" aria-modal="true" aria-label="История сундука">
   <header><h2>История сундука</h2><button type="button" aria-label="Закрыть историю" @click="$emit('close')">×</button></header>
   <section v-for="group in days" :key="group.day"><h3>{{ date(group.day) }}</h3><p v-for="(event,i) in group.events" :key="i">{{ date(group.day) }} · {{ event.text }}</p></section>
   <p v-if="!days.length">История пока пуста.</p>
   <small>За последние 90 дней</small>
   <p>Всего начислено {{ total }} · Открыто сундуков {{ state.chest.history.length }}</p>
  </section>
 </div>
</template>
<style scoped>
.chest-backdrop{position:fixed;inset:0;z-index:40;background:#000a;display:grid;place-items:center;padding:16px}
.chest-history{width:min(100%,440px);max-height:85vh;overflow:auto;background:var(--ship-bg)}
header{display:flex;align-items:center;justify-content:space-between;gap:12px}
header button{min-width:44px;min-height:44px;font-size:1.5rem}
</style>
