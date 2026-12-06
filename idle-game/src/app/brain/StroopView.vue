<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { gameDayKeyFallback } from '../../core'
import { stroopEngine, stroopColors, type StroopRound, type StroopEvent, type StroopColor, type StroopStats } from '../../engines'
import { practiceSeed, type PracticeRound } from '../../meta'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import BrainRules from './BrainRules.vue'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[]}>(),game=useGameStore()
const labels:Record<StroopColor,string>={red:'КРАСНЫЙ',blue:'СИНИЙ',green:'ЗЕЛЁНЫЙ',yellow:'ЖЁЛТЫЙ'}
const phase=ref<'rules'|'countdown'|'playing'|'result'|'interrupted'>('rules'), countdown=ref(3)
const round=shallowRef<StroopRound|null>(null), index=ref(0), before=ref(10), after=ref(10)
const outcome=shallowRef<{q:number;passedAntiAfk:boolean;stats:StroopStats}|null>(null)
const saving=ref(false),saveError=ref(false)
const stimulus=computed(()=>round.value?.stimuli[index.value])
let timer:ReturnType<typeof globalThis.setTimeout>|undefined, generation=0, onset=0, ready=false, started=0
let events:StroopEvent[]=[], day=''
function clear(){if(timer!==undefined)globalThis.clearTimeout(timer);timer=undefined;ready=false}
function interrupt(){
  if(phase.value!=='playing'&&phase.value!=='countdown')return
  generation++;clear();phase.value='interrupted'
}
function visibility(){if(document.visibilityState==='hidden')interrupt()}
function start(){
  const state=game.view.state
  if(!state||game.view.blocked||saving.value)return
  generation++;clear();events=[];outcome.value=null;saveError.value=false
  before.value=state.brain.stroop?.difficulty??10;after.value=before.value
  round.value=stroopEngine.generate(practiceSeed(state),1,before.value)
  day=game.view.feed?.today.day??gameDayKeyFallback(systemClock.nowMs())
  index.value=0;countdown.value=3;phase.value='countdown'
  if(document.visibilityState==='hidden'){interrupt();return}
  const token=generation
  const tick=()=>{
    if(token!==generation)return
    if(countdown.value>1){countdown.value--;timer=globalThis.setTimeout(tick,1000)}
    else {phase.value='playing';void present(token)}
  }
  timer=globalThis.setTimeout(tick,1000)
}
async function present(token:number){
  ready=false
  await nextTick()
  if(token!==generation||phase.value!=='playing'||!round.value)return
  onset=globalThis.performance.now()
  if(index.value===0)started=onset
  events.push({type:'stimulus',index:index.value,atMs:onset})
  ready=true
  timer=globalThis.setTimeout(()=>advance(token),round.value.limitMs)
}
function answer(color:StroopColor){
  if(!ready||phase.value!=='playing'||!round.value)return
  const atMs=globalThis.performance.now()
  if(atMs-onset<=round.value.limitMs)events.push({type:'answer',index:index.value,atMs,color})
  advance(generation)
}
function advance(token:number){
  if(token!==generation||phase.value!=='playing'||!ready||!round.value)return
  clear()
  if(index.value+1>=round.value.stimuli.length){void finish(token);return}
  index.value++;void present(token)
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==generation)return
  const result=stroopEngine.result(current,events)
  outcome.value=result;phase.value='result';saving.value=true
  const durationMs=Math.max(1,Math.round(globalThis.performance.now()-started))
  const practice:PracticeRound={rank:1,difficulty:current.difficulty,q:result.q,passedAntiAfk:result.passedAntiAfk,durationMs,interrupted:false}
  const saved=await (props.submitRound?props.submitRound(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:'stroop',round:practice}))
  if(token!==generation)return
  saveError.value=!saved;after.value=game.view.state?.brain.stroop?.difficulty??before.value;saving.value=false
}
onMounted(()=>{document.addEventListener('visibilitychange',visibility)})
onBeforeUnmount(()=>{generation++;clear();document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
  <section class="brain-field" aria-label="Тест Струпа">
    <BrainRules v-if="phase==='rules'" game="stroop" title="Тест Струпа" :rank="1" rank-name="Классика" rule="Жми цвет букв, а не слово" @start="start()" @back="emit('back')">
      <strong class="brain-word" style="color:var(--brain-blue)">КРАСНЫЙ</strong><p>Ответ: синий</p>
    </BrainRules>
    <h2 v-else>Тест Струпа · {{ before }}</h2>
    <p v-if="phase==='countdown'||phase==='playing'" class="ship-small brain-reminder">Жми цвет букв, а не слово</p>
    <template v-if="phase==='countdown'">
      <div class="brain-center"><strong class="brain-word">{{ countdown }}</strong></div>
    </template>
    <template v-else-if="phase==='playing'&&stimulus">
      <p>{{ index+1 }} / {{ round?.stimuli.length }}</p>
      <div class="brain-center"><strong class="brain-word" :style="{color:'var(--brain-'+stimulus.ink+')'}">{{ labels[stimulus.word] }}</strong></div>
      <div class="brain-buttons">
        <button v-for="color in stroopColors" :key="color" type="button" :class="'brain-'+color" @pointerdown.prevent="answer(color)">{{ labels[color] }}</button>
      </div>
    </template>
    <template v-else-if="phase==='interrupted'">
      <div class="brain-center"><h3>Раунд прерван</h3></div>
      <button class="ship-button" @click="phase='rules'">Ещё раз</button>
      <button class="ship-button" @click="emit('back')">Назад</button>
    </template>
    <template v-else-if="phase==='result'&&outcome">
      <section class="ship-placeholder">
        <h3>Результат</h3>
        <dl class="ship-feed">
          <dt>Точность</dt><dd>{{ Math.round(outcome.stats.accuracy*100) }}%</dd>
          <dt>Медианная реакция</dt><dd>{{ outcome.stats.medianRT===null?'—':Math.round(outcome.stats.medianRT)+' мс' }}</dd>
          <dt>q</dt><dd>{{ Math.round(outcome.q*100) }}%</dd>
          <dt>Ранг</dt><dd>1 → 1</dd>
          <dt>Сложность</dt><dd>{{ before }} → {{ saving?'…':after }}</dd>
        </dl>
        <p v-if="!outcome.passedAntiAfk">Не пройдена проверка участия.</p>
        <p v-if="saveError" role="alert">Не удалось сохранить раунд.</p>
      </section>
      <div class="ship-actions">
        <button class="ship-button" :disabled="saving" @click="phase='rules'">Ещё раз</button>
        <button class="ship-button" :disabled="saving" @click="emit('back')">Назад</button>
      </div>
    </template>
  </section>
</template>
