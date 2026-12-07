<script setup lang="ts">
import { formatInteger } from '../format-number'
import ChestHistory from './ChestHistory.vue'
import { computed,ref } from 'vue'
import { economyConfig,type SaveState,type Command } from '../../meta'
import { artUrl } from './layout'
import SsrPicker from '../crew/SsrPicker.vue'
const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const config=economyConfig.chest
const ready=computed(()=>props.state.chest.points>=config.threshold)
const history=ref(false)
const open=ref(false),working=ref(false)
const maxStars=(id:string)=>(props.state.heroes[id]?.stars??0)>=economyConfig.heroes.rarityCap.SSR
async function choose(heroId:string){
  if(!ready.value||props.busy||working.value||maxStars(heroId))return
  working.value=true
  try{if(await props.dispatch({type:'claim-chest',heroId}))open.value=false}finally{working.value=false}
}
</script>
<template>
  <section class="ship-placeholder chosen-chest" aria-label="Сундук Избранной">
    <div class="chosen-progress" role="button" tabindex="0" aria-label="Сундук Избранной · История сундука" @click="history=true" @keydown.enter="history=true" @keydown.space.prevent="history=true">
      <img :src="artUrl('nav-chest')" alt="" width="64" height="64">
      <div><progress :value="Math.min(state.chest.points,config.threshold)" :max="config.threshold" aria-label="Очки сундука"></progress>
        <p>{{ formatInteger(state.chest.points) }} / {{ config.threshold }}</p></div>
    </div>

    <button v-if="ready" class="ship-button" :disabled="busy||working" @click="open=true">Выбрать героиню</button>
    <SsrPicker v-if="open&&ready" :state="state" :busy="busy||working" @choose="choose" @close="open=false" />
    <ChestHistory v-if="history" :state="state" @close="history=false" />
  </section>
</template>
<style scoped>
.chosen-chest,.chosen-dialog { display:grid; gap:8px; }
.chosen-chest p,.chosen-chest h2,.chosen-dialog h3 { margin:0; }
.chosen-progress { display:grid; grid-template-columns:64px minmax(0,1fr); align-items:center; gap:12px; }
.chosen-progress img { object-fit:contain; }
.chosen-chest progress { width:100%; accent-color:#eac66a; }
</style>
