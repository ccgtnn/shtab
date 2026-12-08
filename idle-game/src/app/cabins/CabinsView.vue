<script setup lang="ts">
import { computed,nextTick,onBeforeUnmount,ref,watch } from 'vue'
import { economyConfig,type SaveState,type EconomyConfig } from '../../meta'
import ScreenHeader from '../ScreenHeader.vue'
import { artUrl } from '../ship/layout'
import { useEveningClock } from '../evening/clock'
import CabinRoom from './CabinRoom.vue'
const props=defineProps<{state:SaveState;config?:EconomyConfig}>()
defineEmits<{back:[]}>()
const {clock,phase}=useEveningClock()
const factions=[{id:'aurora',name:'Аврора',color:'#edca77'},{id:'abyss',name:'Бездна',color:'#b5a0e8'},{id:'forge',name:'Кузня',color:'#e5a276'},{id:'nebula',name:'Туманность',color:'#89cbdc'}] as const
const rarityRank={SSR:0,SR:1,R:2}
const catalog=computed(()=>(props.config??economyConfig).heroes.catalog)
const has=(id:string)=>Object.hasOwn(props.state.heroes,id)
const owned=computed(()=>catalog.value.filter(hero=>has(hero.id)).length)
const decks=computed(()=>factions.map(faction=>({...faction,heroes:catalog.value.filter(hero=>hero.faction===faction.id).sort((a,b)=>Number(has(b.id))-Number(has(a.id))||rarityRank[a.rarity]-rarityRank[b.rarity]||a.name.localeCompare(b.name,'ru'))})))
const selected=ref<string|null>(null),opening=ref<string|null>(null),notice=ref('')
const active=computed(()=>catalog.value.find(hero=>hero.id===selected.value&&has(hero.id)))
let timer:ReturnType<typeof globalThis.setTimeout>|undefined,scrollTop=0
function enter(id:string){
 if(opening.value)return
 if(!has(id)){notice.value='Каюта ждёт хозяйку';return}
 notice.value='';scrollTop=globalThis.scrollY
 const show=()=>{selected.value=id;opening.value=null;globalThis.scrollTo(0,0)}
 if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){show();return}
 opening.value=id;timer=globalThis.setTimeout(show,400)
}
async function leave(){selected.value=null;await nextTick();globalThis.scrollTo(0,scrollTop)}
watch(()=>props.state,()=>{if(selected.value&&!has(selected.value))void leave()})
onBeforeUnmount(()=>globalThis.clearTimeout(timer))
</script>
<template>
 <CabinRoom v-if="active" :key="active.id" :hero="active" :phase="phase" :night-day="clock.day" @back="leave" />
 <section v-show="!active" class="cabins-view">
  <ScreenHeader title="Каюты" :subtitle="owned+'/'+catalog.length+' получено'" @back="$emit('back')" />
  <p class="cabin-notice" role="status" aria-live="polite">{{ notice||'У каждого члена экипажа есть свой уголок.' }}</p>
  <section v-for="deck in decks" :key="deck.id" class="cabin-deck" :style="{'--deck-color':deck.color}" :aria-label="deck.name">
   <header><img :src="artUrl('faction-'+deck.id)" alt="" width="36" height="36"><h3>{{ deck.name }}</h3><span>{{ deck.heroes.filter(hero=>has(hero.id)).length }}/{{ deck.heroes.length }}</span></header>
   <div class="cabin-doors">
    <button v-for="hero in deck.heroes" :key="hero.id" type="button" class="cabin-door" :class="{empty:!has(hero.id),opening:opening===hero.id}" :data-hero="hero.id" :aria-label="has(hero.id)?'Каюта · '+hero.name:'Пустая каюта · '+hero.name" :disabled="!!opening" @click="enter(hero.id)">
     <i class="door-leaf left" aria-hidden="true" /><i class="door-leaf right" aria-hidden="true" />
     <span class="door-person"><span class="cabin-porthole"><img v-if="has(hero.id)" :src="artUrl('hero-'+hero.id+'-face')" alt="" width="52" height="52" loading="lazy"></span><span class="cabin-light" /><strong>{{ has(hero.id)?hero.name:'Пусто' }}</strong></span>
    </button>
   </div>
  </section>
 </section>
</template>
<style scoped>
.cabins-view {display:grid;gap:16px;min-width:0}
.cabin-notice {font-size:.85rem;color:#b3c2d6;margin:0;min-height:2.4em;line-height:1.4}
.cabin-deck {padding:12px 8px;background:linear-gradient(#202b3a,#151e2c);border:1px solid #ffffff16;border-radius:16px;min-width:0}
.cabin-deck header {display:flex;align-items:center;gap:8px;margin-bottom:12px;color:var(--deck-color)}
.cabin-deck h3 {margin:0;flex:1;font-size:1.05rem}.cabin-deck header span {font-size:.85rem}
.cabin-doors {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.cabin-door {position:relative;isolation:isolate;overflow:hidden;height:112px;min-width:0;padding:10px 2px 7px;color:#edf1f8;border:1px solid var(--deck-color);border-radius:13px 13px 7px 7px;background:#090e17;font:inherit;cursor:pointer}
.door-leaf {position:absolute;top:0;bottom:0;width:50%;z-index:-1;background:linear-gradient(110deg,#3a4757,#1c2634);transition:transform 400ms ease}
.door-leaf.left {left:0;border-right:1px solid #0005}.door-leaf.right {right:0}
.door-person {display:grid;justify-items:center;gap:6px;transition:opacity 400ms ease}
.cabin-porthole {display:block;width:52px;height:52px;border:2px solid var(--deck-color);border-radius:50%;background:#050810;box-shadow:0 0 9px #0009;overflow:hidden}
.cabin-porthole img {display:block;width:100%;height:100%;object-fit:cover}
.cabin-light {display:block;width:28px;height:3px;border-radius:3px;background:var(--deck-color);box-shadow:0 0 7px var(--deck-color)}
.cabin-door strong {max-width:100%;font-size:11px;line-height:1.2;white-space:nowrap}
.cabin-door.empty {border-color:#3b4657;color:#778294}.empty .door-leaf {background:linear-gradient(#1c2532,#101722)}.empty .cabin-porthole {border-color:#394251}.empty .cabin-light {background:#333b47;box-shadow:none}
.cabin-door.opening .door-leaf.left {transform:translateX(-100%)}.cabin-door.opening .door-leaf.right {transform:translateX(100%)}.cabin-door.opening .door-person {opacity:0}
.cabin-door:disabled {cursor:wait}
@media(prefers-reduced-motion:reduce){.door-leaf,.door-person {transition:none}}
</style>
