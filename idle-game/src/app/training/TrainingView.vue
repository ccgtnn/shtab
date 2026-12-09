<script setup lang="ts">
import { formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed } from 'vue'
import { lazyScreen } from '../lazy-screen'
import { bonusBoardAvailable,neurosyncBonus,type PracticeRound,type TrainingZone } from '../../meta'
import type { GameDay } from '../../core'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import { trainingClock } from './clock'
import { gameNames,zoneNames } from './labels'
import TrainingRewards from './TrainingRewards.vue'
import './training.css'
const props=defineProps<{day:GameDay}>()
const completeArt=import.meta.env.BASE_URL+'art/training-complete.webp'
const emit=defineEmits<{back:[];bonus:[TrainingZone]}>(),game=useGameStore()
const games={navigator:lazyScreen(()=>import('../brain/NavigatorRoute.vue')),stroop:lazyScreen(()=>import('../brain/StroopView.vue')),memory:lazyScreen(()=>import('../brain/MemoryView.vue')),hiddenrule:lazyScreen(()=>import('../brain/HiddenRuleView.vue')),nback:lazyScreen(()=>import('../brain/NbackView.vue')),tower:lazyScreen(()=>import('../brain/TowerView.vue'))}
const training=computed(()=>game.view.state?.training)
const neuroBonus=computed(()=>game.view.state?neurosyncBonus(game.view.state,props.day):0)
const bonusZone=computed(()=>{
  const state=game.view.state,t=training.value
  return state&&t&&t.day===props.day&&t.attempt===1&&t.zone!=='free'&&bonusBoardAvailable(state,t.day,t.zone)?t.zone:null
})
const total=computed(()=>training.value?.games.length??5)
const index=computed(()=>training.value?.rounds.length??0)
const current=computed(()=>training.value?.games[index.value])
const component=computed(()=>current.value&&Object.hasOwn(games,current.value)?games[current.value as keyof typeof games]:null)
async function submit(round:PracticeRound){
  const t=training.value,g=current.value,i=index.value
  if(!t||!g||i>=t.games.length)return false
  const {day}=trainingClock(systemClock.nowMs(),game.serverOffsetMs,game.view.feed,game.view.sandboxDay)
  const saved=await game.dispatch({type:'TRAINING_ROUND',id:t.id,index:i,game:g,round,serverToday:day})
  return saved&&game.view.state?.training?.id===t.id&&(game.view.state.training.rounds.length>i)
}
</script>
<template>
  <section v-if="training" class="training-view">
    <template v-if="index<total&&component">
      <component :is="component" :key="training.id+':'+index" :submit-round="submit" @back="emit('back')">
      <template #header-extra>
      <div class="training-heading"><strong>Раунд {{ index+1 }} из {{ total }}</strong><span>{{ zoneNames[training.zone] }} · заход {{ training.attempt }}</span></div>
      <div class="training-progress" :style="{gridTemplateColumns:'repeat('+total+',1fr)'}"><span v-for="i in total" :key="i" :class="{done:i<=index,current:i===index+1}"/></div>
      </template>
      </component>
    </template>
    <template v-else-if="index===total">
    <ScreenHeader title="Тренировка завершена!" @back="emit('back')" />
    <section class="ship-placeholder ship-home-card">
      <img class="training-complete-art" :src="completeArt" width="200" height="200" alt="">
      <p>{{ zoneNames[training.zone] }} · заход {{ training.attempt }}</p>
      <dl class="ship-feed">
        <template v-for="(round,i) in training.rounds" :key="i">
          <dt>{{ i+1 }}. {{ gameNames[round.game] }}</dt><dd>q {{ formatDecimal(round.q*100) }}%</dd>
        </template>
      </dl>
      <p class="training-neurosync-result">Нейросинхрон отряда: +{{ formatDecimal((neuroBonus*100)) }}% до конца дня<span v-if="!training.neurosyncImproved"> · без изменений</span></p>
      <h3>Награда</h3>
      <TrainingRewards v-if="training.reward" :reward="training.reward"/>
      <div v-if="bonusZone" class="training-bonus-actions">
        <button class="ship-button" @click="emit('bonus',bonusZone)">Бонусная игра</button>
        <button class="ship-button" @click="emit('back')">Позже</button>
      </div>
      <p class="ship-small">Дробные остатки сохраняются до следующего начисления.</p>
    </section>
    </template>
    <ScreenHeader v-else title="Тренировка" @back="emit('back')" />
  </section>
  <ScreenHeader v-else title="Тренировка" @back="emit('back')" />
</template>

<style scoped>
.training-bonus-actions {display:flex;justify-content:center;gap:8px}
.training-bonus-actions button:first-child {background:var(--ship-accent);color:var(--ship-bg);font-weight:700}
</style>
