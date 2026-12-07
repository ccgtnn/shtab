<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref } from 'vue'
import { gameDayKeyFallback, type GameDay } from '../../core'
import { currenciesA,economyConfig,type Command,type CompartmentId,type SaveState } from '../../meta'
import { systemClock } from '../../infra'
import { artUrl,bandClip,bandPosition,shipBands,visibleBands,SHIP_WIDTH,SHIP_HEIGHT } from './layout'
import { afkPreview } from './afk-preview'
import CompartmentSheet from './CompartmentSheet.vue'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import CurrencyIcon from './CurrencyIcon.vue'
const props=defineProps<{state:SaveState;day?:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const collected=ref(false)
const selected=ref<CompartmentId|null>(null),working=ref(false),now=ref(systemClock.nowMs())
const dailyReady=computed(()=>props.state.lastDailyLogin===null||props.state.lastDailyLogin<(props.day??gameDayKeyFallback(now.value)))
const lit=computed(()=>new Set(visibleBands(props.state.compartments).map(b=>b.id)))
const afk=computed(()=>afkPreview(props.state,now.value))
let timer:ReturnType<typeof globalThis.setInterval>|undefined
onMounted(()=>{timer=globalThis.setInterval(()=>{now.value=systemClock.nowMs()},1000)})
onBeforeUnmount(()=>{if(timer!==undefined)globalThis.clearInterval(timer)})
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
    <div class="ship-art">
      <img class="ship-space" :src="artUrl('space-bg')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="">
      <img class="ship-base" :src="artUrl('ship-off')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="Корабль Mk.I">
      <img v-for="band in shipBands" :key="band.id" class="ship-lit" :class="{lit:lit.has(band.id)}" :src="artUrl('ship-on')" :width="SHIP_WIDTH" :height="SHIP_HEIGHT" decoding="async" alt="" :style="{clipPath:bandClip(band)}">
      <button v-for="band in shipBands" :key="band.id" type="button" class="ship-band" :style="bandPosition(band)" :aria-label="band.label+', уровень '+state.compartments[band.id]" @click="selected=band.id">
        <span class="ship-level-badge" :class="{muted:!lit.has(band.id)}">ур. {{ state.compartments[band.id] }}</span>
      </button>
    </div>
    <button class="ship-button" :disabled="busy||!dailyReady" @click="dispatch({type:'daily-login'})">{{ dailyReady?`Забрать ${economyConfig.dailyLogin.crystals} 💎`:'Завтра снова' }}</button>
    <div class="afk-panel">
      <div class="afk-row">
        <img class="afk-chest" :src="artUrl('afk-chest')" width="40" height="40" decoding="async" alt="">
        <div class="afk-amounts" aria-label="Предполагаемая награда AFK">
          <span v-for="currency in currenciesA" :key="currency">+{{ afk.reward[currency].toLocaleString('ru-RU') }} <CurrencyIcon :currency="currency" /></span>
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
