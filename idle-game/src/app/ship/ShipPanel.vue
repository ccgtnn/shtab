<script setup lang="ts">
import { formatInteger } from '../format-number'
import { computed,onMounted,onBeforeUnmount,ref } from 'vue'
import { gameDayKeyFallback, type GameDay } from '../../core'
import { activeSeason,currenciesA,type Command,type CompartmentId,type SaveState } from '../../meta'
import { systemClock } from '../../infra'
import { artUrl,bandClip,bandPosition,shipBands,visibleBands,SHIP_WIDTH,SHIP_HEIGHT } from './layout'
import { afkPreview } from './afk-preview'
import CompartmentSheet from './CompartmentSheet.vue'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import CurrencyIcon from './CurrencyIcon.vue'
import ShipLife from './ShipLife.vue'
const props=defineProps<{state:SaveState;day?:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const collected=ref(false),paused=ref(document.hidden)
const visibility=()=>{paused.value=document.hidden}
const selected=ref<CompartmentId|null>(null),working=ref(false),now=ref(systemClock.nowMs())
const dailyReady=computed(()=>props.state.lastDailyLogin===null||props.state.lastDailyLogin<(props.day??gameDayKeyFallback(now.value)))
const lit=computed(()=>new Set(visibleBands(props.state.compartments).map(b=>b.id)))
const afk=computed(()=>afkPreview(props.state,now.value,props.day))
let timer:ReturnType<typeof globalThis.setInterval>|undefined
onMounted(()=>{document.addEventListener('visibilitychange',visibility);timer=globalThis.setInterval(()=>{now.value=systemClock.nowMs()},1000)})
onBeforeUnmount(()=>{document.removeEventListener('visibilitychange',visibility);if(timer!==undefined)globalThis.clearInterval(timer)})
async function upgrade(id:CompartmentId){
  if(working.value||props.busy)return
  working.value=true
  try{if(await props.dispatch({type:'UPGRADE_COMPARTMENT',id}))selected.value=null}
  finally{working.value=false;now.value=systemClock.nowMs()}
}
async function collect(){
  if(working.value||props.busy)return
  working.value=true
  try{collected.value=await props.dispatch({type:'COLLECT_AFK'})}
  finally{working.value=false;now.value=systemClock.nowMs()}
}
</script>
<template>
  <section aria-label="Корабль Mk.I" class="ship-panel">
    <div class="ship-art" :class="{'ship-paused':paused}">
      <svg v-if="activeSeason(day??gameDayKeyFallback(now)).id==='new-year'" class="ship-garland" viewBox="0 0 400 40" aria-hidden="true">
        <path d="M0 6 Q100 38 200 6 Q300 38 400 6" fill="none" stroke="#9b864b" stroke-width="2" />
        <circle v-for="n in 15" :key="n" :cx="n*25" :cy="6+16*Math.abs(Math.sin(n*Math.PI/8))" r="4" :style="{animationDelay:n*.17+'s'}" />
      </svg>
      <slot name="cargo" />
      <img class="ship-space" :src="artUrl('space-bg')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="">
      <img class="ship-base" :src="artUrl('ship-off')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="Корабль Mk.I">
      <img v-for="band in shipBands" :key="band.id" class="ship-lit" :class="{lit:lit.has(band.id)}" :src="artUrl('ship-on')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="" :style="{clipPath:bandClip(band)}">
      <ShipLife :levels="state.compartments" />
      <button v-for="band in shipBands" :key="band.id" type="button" class="ship-band" :style="bandPosition(band)" :aria-label="band.label+', уровень '+state.compartments[band.id]" @click="selected=band.id">
        <span class="ship-level-badge" :class="{muted:!lit.has(band.id)}">ур. {{ state.compartments[band.id] }}</span>
      </button>
    </div>
    <slot name="navigation" />
    <button class="ship-button" :disabled="busy||!dailyReady" @click="dispatch({type:'daily-login'})">{{ dailyReady?`Забрать ${activeSeason(day??gameDayKeyFallback(now)).dailyCrystals} 💎`:'Завтра снова' }}</button>
    <div class="afk-panel">
      <div class="afk-row">
        <img class="afk-chest" :src="artUrl('afk-chest')" width="40" height="40" decoding="async" alt="">
        <div class="afk-amounts" aria-label="Предполагаемая награда AFK">
          <span v-for="currency in currenciesA" :key="currency">+{{ formatInteger(afk.reward[currency]) }} <CurrencyIcon :currency="currency" /></span>
        </div>
        <button type="button" class="ship-button" :disabled="busy||working||afk.hours<=0" @click="collect">Собрать</button>
      </div>
      <progress class="afk-progress" :value="afk.percent" max="100" aria-label="Заполнение хранилища" />
      <p v-if="afk.percent>=100" class="ship-small afk-full">Хранилище заполнено</p>
    </div>
    <section v-if="collected&&state.equipment.lastDrops.length" class="ship-placeholder"><h3>Экипировка AFK</h3><EquipmentRewards :drops="state.equipment.lastDrops" /><button class="ship-button" @click="collected=false">Закрыть</button></section>
    <CompartmentSheet v-if="selected" :state="state" :id="selected" :busy="busy||working" @close="selected=null" @upgrade="upgrade" />
  </section>
</template>

<style scoped>
.ship-band {z-index:2}
.ship-paused .ship-garland circle {animation-play-state:paused}
.ship-garland {position:absolute;top:0;left:0;width:100%;z-index:4;pointer-events:none}
.ship-garland circle {fill:#ffe5a0;filter:drop-shadow(0 0 4px #ffcf65);animation:garland-glow 2.4s ease-in-out infinite alternate}
@keyframes garland-glow {from{opacity:.5}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.ship-garland circle {animation:none}}
</style>
