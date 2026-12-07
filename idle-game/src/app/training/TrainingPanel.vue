<script setup lang="ts">
import { formatDecimal } from '../format-number'
import { computed,ref,onMounted,onBeforeUnmount } from 'vue'
import { bonusBoardAvailable,dailyGames,economyConfig,trainingZone,trainingHour,trainingAttempt,trainingScale,trainingZones,trainingPreview,type TrainingZone } from '../../meta'
import { randomKey,systemClock } from '../../infra'
import { useGameStore } from '../store'
import { trainingClock } from './clock'
import { zoneNames } from './labels'
import { artUrl } from '../ship/layout'
import TrainingRewards from './TrainingRewards.vue'
import './training.css'
defineProps<{hideTitle?:boolean}>()
const emit=defineEmits<{open:[];bonus:[TrainingZone]}>(),game=useGameStore()
const now=ref(systemClock.nowMs()),starting=ref(false)
let timer:ReturnType<typeof globalThis.setInterval>|undefined
onMounted(()=>{timer=globalThis.setInterval(()=>{now.value=systemClock.nowMs()},1000)})
onBeforeUnmount(()=>{if(timer!==undefined)globalThis.clearInterval(timer)})
const clock=computed(()=>trainingClock(now.value,game.serverOffsetMs,game.view.feed,game.view.sandboxDay))
const zone=computed(()=>trainingZone(clock.value.correctedNowMs))
const hour=computed(()=>trainingHour(clock.value.correctedNowMs))
const active=computed(()=>{const t=game.view.state?.training;return t&&t.rounds.length<t.games.length?t:null})
const attempt=computed(()=>active.value?.attempt??(game.view.state?trainingAttempt(game.view.state,clock.value.day,zone.value):1))
const rewardZone=computed(()=>active.value?.zone??zone.value)
const percent=computed(()=>trainingScale(rewardZone.value,attempt.value)*100)
const reward=computed(()=>game.view.state?trainingPreview(game.view.state,rewardZone.value,attempt.value,undefined,clock.value.day):null)
function zoneState(z:TrainingZone){
  if(game.view.state&&trainingAttempt(game.view.state,clock.value.day,z)>1)return 'done'
  if(zone.value===z)return 'ready'
  const logicalHour=hour.value<economyConfig.training.zones.morning[0]!?hour.value+24:hour.value
  return logicalHour<economyConfig.training.zones[z][0]!?'upcoming':'missed'
}
const bonusZones=computed(()=>trainingZones.filter(z=>game.view.state&&bonusBoardAvailable(game.view.state,clock.value.day,z)))
const stateLabels={done:'выполнена',ready:'готова',missed:'пропущена',upcoming:'впереди'}
const zoneLabel=(z:TrainingZone)=>zoneNames[z]+' — '+stateLabels[zoneState(z)]
async function open(){
  if(starting.value||!game.view.state||game.view.blocked)return
  if(active.value){emit('open');return}
  starting.value=true
  try{
    const time=trainingClock(systemClock.nowMs(),game.serverOffsetMs,game.view.feed,game.view.sandboxDay)
    const id=randomKey(),slot=trainingZone(time.correctedNowMs)
    const saved=await game.dispatch({type:'START_TRAINING',id,...time,games:dailyGames(time.day),attempt:trainingAttempt(game.view.state,time.day,slot)})
    if(saved&&game.view.state?.training?.id===id)emit('open')
  }finally{starting.value=false}
}
</script>
<template>
  <section class="ship-placeholder ship-home-card training-panel">
    <h2 v-if="!hideTitle">Тренировка дня</h2>
    <div class="training-zones">
      <span v-for="z in trainingZones" :key="z" class="training-zone" :class="zoneState(z)" role="img" :aria-label="zoneLabel(z)" :title="zoneLabel(z)">
        <img :src="artUrl('zone-'+z)" width="48" height="48" decoding="async" alt="">
        <span v-if="zoneState(z)==='done'" class="training-zone-check" aria-hidden="true">✓</span>
      </span>
    </div>
    <p v-if="zone==='free'&&!active">Наград до утра нет. Свободная тренировка может улучшить Нейросинхрон.</p>
    <template v-else>
      <p>{{ zoneNames[rewardZone] }} · {{ attempt===1?'Первый заход':attempt===2?'Второй заход':'Заход '+attempt }}: {{ formatDecimal(percent) }}%</p>
      <p class="ship-small">Максимальная награда</p>
      <TrainingRewards v-if="reward" :reward="reward"/>
    </template>
    <button class="ship-button" :disabled="!game.view.state||game.view.blocked||starting" @click="open">
      {{ active?'Продолжить: раунд '+(active.rounds.length+1)+' из '+active.games.length:zone==='free'?'Свободная тренировка':'Начать тренировку' }}
    </button>
    <button v-for="z in bonusZones" :key="z" class="ship-button" :disabled="game.view.blocked" @click="emit('bonus',z)">Бонусная игра · {{ zoneNames[z].toLowerCase() }}</button>
  </section>
</template>
