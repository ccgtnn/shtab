<script setup lang="ts">
import { computed,ref } from 'vue'
import type { GameDay } from '../core'
import { itemDefinition,adventAvailability,activeSeason,economyConfig,type SaveState,type Command } from '../meta'
import ScreenBackdrop from './ScreenBackdrop.vue'
import ScreenHeader from './ScreenHeader.vue'
import { artUrl } from './ship/layout'
const props=defineProps<{state:SaveState;day:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
defineEmits<{back:[];tree:[]}>()
const working=ref(false),notice=ref('')
const event=computed(()=>activeSeason(props.day))
const cells=computed(()=>economyConfig.seasons.advent.map((gift,index)=>({day:index+1,date:index+18,gift,status:adventAvailability(props.state,index+1,props.day)})))
async function claim(day:number){
 if(props.busy||working.value)return
 working.value=true;notice.value=''
 try{notice.value=await props.dispatch({type:'claim-advent',day})?'Подарок отправлен в Трюм':'Подарок пока недоступен'}finally{working.value=false}
}
</script>
<template>
 <ScreenBackdrop art="bg-new-year" />
 <ScreenHeader title="Новогодний календарь" @back="$emit('back')" />
 <p v-if="event.eventYear===null" class="ship-placeholder">Календарь откроется 18 декабря. Заберите подарки до конца игрового дня 14 января.</p>
 <template v-else>
  <button class="ship-button" aria-label="Ёлка корабля" @click="$emit('tree')">🎄 Ёлка корабля</button>
  <p>Подарки {{ event.eventYear }} года · пропущенные дни доступны до 14 января включительно.</p>
  <div class="advent-grid">
   <button v-for="cell in cells" :key="cell.day" class="ship-button advent-cell" :class="'advent-'+cell.status" :disabled="busy||working||cell.status!=='available'" :aria-label="cell.date+' декабря · '+(cell.status==='claimed'?'получено':cell.status==='future'?'позже':'забрать подарок')" @click="claim(cell.day)">
    <strong>{{ cell.date }}.12</strong><img :src="artUrl('season-gift')" alt="" width="64" height="64">
    <small>{{ cell.status==='claimed'?'Получено':cell.status==='future'?'Позже':'Забрать' }}</small>
    <span v-if="cell.gift.crystals">{{ cell.gift.crystals }} 💎</span>
    <small v-for="(count,id) in cell.gift.items" :key="id">{{ count }} × {{ itemDefinition(id)?.name }}</small>
   </button>
  </div>
 </template>
 <p v-if="notice" role="status">{{ notice }}</p>
</template>
<style scoped>
.advent-grid {padding:12px;background:rgba(17,23,34,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border-radius:var(--ship-radius);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.advent-cell {display:grid;justify-items:center;gap:6px;padding:10px 4px;border-color:#efd080}
.advent-cell img {object-fit:contain}
.advent-claimed {opacity:.65}
.advent-future {opacity:.4}
</style>
