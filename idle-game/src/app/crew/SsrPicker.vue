<script setup lang="ts">
import { economyConfig,isSummonOnly,type SaveState } from '../../meta'
import { artUrl } from '../ship/layout'
import { factions,roles } from './crew-model'
const props=defineProps<{state:SaveState;busy:boolean;count?:number}>()
const emit=defineEmits<{choose:[id:string];close:[]}>()
const heroes=economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR'&&!isSummonOnly(h.id))
const unavailable=(id:string)=>(props.state.heroes[id]?.stars??0)+(props.count??1)>economyConfig.heroes.rarityCap.SSR
function choose(id:string) {if(!props.busy&&!unavailable(id))emit('choose',id)}
</script>
<template>
  <div class="chosen-overlay" @click.self="!busy&&emit('close')">
    <section class="ship-placeholder chosen-dialog" role="dialog" aria-modal="true" aria-label="Выбрать героиню">
      <h3>Выберите SSR</h3>
      <button v-for="hero in heroes" :key="hero.id" type="button" class="ship-button chosen-option" :disabled="busy||unavailable(hero.id)" :data-hero-id="hero.id" @click="choose(hero.id)">
        <img :src="artUrl('hero-'+hero.id+'-face')" alt="" width="64" height="64">
        <span><strong>{{ hero.name }}</strong><br>{{ factions[hero.faction] }} · {{ roles[hero.role] }}<br><small v-if="unavailable(hero.id)">макс. ★ / недостаточно места для выбранного количества</small><small v-else-if="state.heroes[hero.id]">есть ★{{ state.heroes[hero.id]?.stars }}</small></span>
      </button>
      <button class="ship-button" :disabled="busy" @click="emit('close')">Отмена</button>
    </section>
  </div>
</template>
<style scoped>
.chosen-dialog {display:grid;gap:8px;width:min(100%,400px);max-height:85vh;overflow:auto;background:var(--ship-bg)}
.chosen-dialog h3 {margin:0}
.chosen-overlay {position:fixed;inset:0;z-index:60;background:#000a;display:grid;place-items:center;padding:16px}
.chosen-option {display:flex;align-items:center;gap:12px;text-align:left}
.chosen-option img {flex:none;object-fit:cover;border:2px solid #eac66a;border-radius:8px}
</style>
