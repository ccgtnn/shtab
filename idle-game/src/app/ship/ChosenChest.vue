<script setup lang="ts">
import ChestHistory from './ChestHistory.vue'
import { computed,ref } from 'vue'
import { economyConfig,type SaveState,type Command } from '../../meta'
import { artUrl } from './layout'
import { factions,roles } from '../crew/crew-model'
const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const config=economyConfig.chest
const heroes=economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR')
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
  <section class="ship-placeholder chosen-chest">
    <button type="button" class="ship-button" @click="history=true">Сундук Избранной</button>
    <div class="chosen-progress" role="button" tabindex="0" aria-label="История сундука" @click="history=true" @keydown.enter="history=true" @keydown.space.prevent="history=true">
      <img :src="artUrl('nav-chest')" alt="" width="64" height="64">
      <div><progress :value="Math.min(state.chest.points,config.threshold)" :max="config.threshold" aria-label="Очки сундука"></progress>
        <p>{{ state.chest.points }} / {{ config.threshold }}</p></div>
    </div>
    <p class="ship-small">Штанга +{{ config.points.barbell }} · Идеальный сон +{{ config.points.ideal_sleep }} · ⭐ задача +{{ config.points.main_task }}</p>
    <button v-if="ready" class="ship-button" :disabled="busy||working" @click="open=true">Выбрать героиню</button>
    <div v-if="open&&ready" class="chosen-overlay" @click.self="open=false">
      <section class="ship-placeholder chosen-dialog" role="dialog" aria-modal="true" aria-label="Выбрать героиню">
        <h3>Выберите SSR</h3>
        <button v-for="hero in heroes" :key="hero.id" type="button" class="ship-button chosen-option" :disabled="busy||working||maxStars(hero.id)" :data-hero-id="hero.id" @click="choose(hero.id)">
          <img :src="artUrl('hero-'+hero.id+'-face')" alt="" width="64" height="64">
          <span><strong>{{ hero.name }}</strong><br>{{ factions[hero.faction] }} · {{ roles[hero.role] }}<br><small v-if="maxStars(hero.id)">макс. ★</small><small v-else-if="state.heroes[hero.id]">есть ★{{ state.heroes[hero.id]?.stars }}</small></span>
        </button>
        <button class="ship-button" :disabled="working" @click="open=false">Отмена</button>
      </section>
    </div>
    <ChestHistory v-if="history" :state="state" @close="history=false" />
  </section>
</template>
<style scoped>
.chosen-chest,.chosen-dialog { display:grid; gap:8px; }
.chosen-chest p,.chosen-chest h2,.chosen-dialog h3 { margin:0; }
.chosen-progress { display:grid; grid-template-columns:64px minmax(0,1fr); align-items:center; gap:12px; }
.chosen-progress img { object-fit:contain; }
.chosen-chest progress { width:100%; accent-color:#eac66a; }
.chosen-overlay { position:fixed; inset:0; z-index:30; background:#000a; display:grid; place-items:center; padding:16px; }
.chosen-dialog { width:min(100%,400px); max-height:85vh; overflow:auto; background:var(--ship-bg); }
.chosen-option { display:flex; align-items:center; gap:12px; text-align:left; }
.chosen-option img { flex:none; object-fit:cover; border:2px solid #eac66a; border-radius:8px; }
</style>
