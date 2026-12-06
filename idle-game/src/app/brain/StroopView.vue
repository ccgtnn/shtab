<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { gameDayKeyFallback } from '../../core'
import { stroopEngine, stroopPalette, stroopDisplayMs, stroopRankNames, type StroopRound, type StroopEvent, type StroopColor, type StroopStats } from '../../engines'
import { initialProgress, practiceSeed, type PracticeRound } from '../../meta'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import BrainRules from './BrainRules.vue'
import './stroop.css'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[]}>(),game=useGameStore()
const labels:Record<StroopColor,string>={red:'КРАСНЫЙ',blue:'СИНИЙ',green:'ЗЕЛЁНЫЙ',yellow:'ЖЁЛТЫЙ',orange:'ОРАНЖЕВЫЙ',purple:'ФИОЛЕТОВЫЙ'}
const progress=computed(()=>game.view.state?.brain.stroop??initialProgress())
const rankName=(rank:number)=>stroopRankNames[rank-1]??stroopRankNames[0]
const newRules=['Жми цвет букв, а не слово','Два новых цвета: оранжевый и фиолетовый.','Сплошная рамка — цвет букв; пунктирная — значение слова.','Слово меняет позицию и при сложности от 50 исчезает до конца времени ответа.','Считай про себя, сколько раз было слово «КРАСНЫЙ», независимо от цвета букв.'] as const
const phase=ref<'rules'|'countdown'|'playing'|'count'|'result'|'interrupted'>('rules'), countdown=ref(3)
const round=shallowRef<StroopRound|null>(null), index=ref(0), before=ref(initialProgress()), after=ref(initialProgress())
const outcome=shallowRef<{q:number;passedAntiAfk:boolean;stats:StroopStats}|null>(null)
const saving=ref(false),saveError=ref(false)
const stimulus=computed(()=>round.value?.stimuli[index.value])
const palette=computed(()=>stroopPalette(round.value?.rank??progress.value.rank))
const shown=ref(true)
const positionStyle=computed(()=>{
  const pos=stimulus.value?.position??4
  const align=['start','center','end'] as const
  return {alignSelf:align[Math.floor(pos/3)]!,justifySelf:align[pos%3]!}
})
let timer:ReturnType<typeof globalThis.setTimeout>|undefined, hideTimer:ReturnType<typeof globalThis.setTimeout>|undefined, generation=0, onset=0, ready=false, started=0
let events:StroopEvent[]=[], day=''
function clear(){if(timer!==undefined)globalThis.clearTimeout(timer);if(hideTimer!==undefined)globalThis.clearTimeout(hideTimer);timer=undefined;hideTimer=undefined;ready=false}
function interrupt(){
  if(phase.value!=='playing'&&phase.value!=='countdown'&&phase.value!=='count')return
  generation++;clear();phase.value='interrupted'
}
function visibility(){if(document.visibilityState==='hidden')interrupt()}
function start(){
  const state=game.view.state
  if(!state||game.view.blocked||saving.value)return
  generation++;clear();events=[];outcome.value=null;saveError.value=false
  before.value={...progress.value};after.value={...before.value}
  round.value=stroopEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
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
  ready=false;shown.value=true
  await nextTick()
  if(token!==generation||phase.value!=='playing'||!round.value)return
  onset=globalThis.performance.now()
  if(index.value===0)started=onset
  events.push({type:'stimulus',index:index.value,atMs:onset})
  ready=true
  const current=round.value,displayMs=stroopDisplayMs(current)
  if(displayMs<current.limitMs)hideTimer=globalThis.setTimeout(()=>{if(token===generation)shown.value=false},displayMs)
  const expire=()=>{
    if(token!==generation||!ready)return
    const remaining=current.limitMs-(globalThis.performance.now()-onset)
    if(remaining>0){timer=globalThis.setTimeout(expire,Math.ceil(remaining));return}
    advance(token)
  }
  timer=globalThis.setTimeout(expire,current.limitMs)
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
  if(index.value+1>=round.value.stimuli.length){
    if(round.value.rank===5)phase.value='count';else void finish(token)
    return
  }
  index.value++;void present(token)
}
function chooseCount(value:number){
  if(phase.value!=='count'||!round.value?.countOptions?.includes(value))return
  events.push({type:'count',value,atMs:globalThis.performance.now()});void finish(generation)
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==generation)return
  const result=stroopEngine.result(current,events)
  outcome.value=result;phase.value='result';saving.value=true
  const durationMs=Math.max(1,Math.round(globalThis.performance.now()-started))
  const practice:PracticeRound={rank:current.rank,difficulty:current.difficulty,q:result.q,passedAntiAfk:result.passedAntiAfk,durationMs,interrupted:false}
  const saved=await (props.submitRound?props.submitRound(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:'stroop',round:practice}))
  if(token!==generation)return
  saveError.value=!saved;after.value={...progress.value};saving.value=false
}
onMounted(()=>{document.addEventListener('visibilitychange',visibility)})
onBeforeUnmount(()=>{generation++;clear();document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
  <section class="brain-field" aria-label="Тест Струпа">
    <BrainRules v-if="phase==='rules'" game="stroop" title="Тест Струпа" :rank="progress.rank" :rank-name="rankName(progress.rank)" :rule="progress.rank<3?newRules[0]:newRules[2]" @start="start()" @back="emit('back')">
      <strong v-if="progress.rank>1" class="stroop-new-rule">Новое: {{ newRules[progress.rank-1] }}</strong>
      <p v-if="progress.rank>=4&&progress.rank!==4">{{ newRules[3] }}</p>
      <strong class="brain-word" :class="{'stroop-frame':progress.rank>=3}" style="color:var(--brain-blue)">КРАСНЫЙ</strong><p>Ответ: синий</p>
      <template v-if="progress.rank>=3"><strong class="brain-word stroop-frame dashed" style="color:var(--brain-blue)">КРАСНЫЙ</strong><p>Ответ: красный</p></template>
    </BrainRules>
    <h2 v-else>Тест Струпа · {{ before.difficulty }}</h2>
    <template v-if="phase==='countdown'||phase==='playing'">
      <p v-if="before.rank<3" class="ship-small brain-reminder">Жми цвет букв, а не слово</p>
      <div v-else class="stroop-legend ship-small"><span class="stroop-legend-solid">Цвет букв</span><span class="stroop-legend-dashed">Значение слова</span></div>
      <p v-if="before.rank===5" class="ship-small brain-reminder">Считай слова «КРАСНЫЙ».</p>
    </template>
    <template v-if="phase==='countdown'">
      <div class="brain-center"><strong class="brain-word">{{ countdown }}</strong></div>
    </template>
    <template v-else-if="phase==='playing'&&stimulus">
      <p>{{ index+1 }} / {{ round?.stimuli.length }}</p>
      <div class="brain-center" :class="{'stroop-field':before.rank>=4}">
        <strong class="brain-word" :class="{'stroop-frame':before.rank>=3,dashed:stimulus.rule==='word'}" :style="{color:'var(--brain-'+stimulus.ink+')',...(before.rank>=4?positionStyle:{})}">
          <span :class="{'stroop-word-hidden':!shown}">{{ labels[stimulus.word] }}</span>
        </strong>
      </div>
      <div class="brain-buttons" :class="{'stroop-six-buttons':before.rank>=2}">
        <button v-for="color in palette" :key="color" type="button" :class="'brain-'+color" @pointerdown.prevent="answer(color)">{{ labels[color] }}</button>
      </div>
    </template>
    <template v-else-if="phase==='count'&&round">
      <section class="ship-placeholder"><h3>Сколько раз было слово КРАСНЫЙ?</h3><p>Считай именно слово, не цвет букв.</p></section>
      <div class="brain-buttons stroop-count-buttons">
        <button v-for="value in round.countOptions" :key="value" type="button" @click="chooseCount(value)">{{ value }}</button>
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
        <p v-if="after.rank>before.rank">Поздравляем! Новый ранг: {{ rankName(after.rank) }}</p>
        <dl class="ship-feed">
          <dt>Точность</dt><dd>{{ Math.round(outcome.stats.accuracy*100) }}%</dd>
          <dt>Медианная реакция</dt><dd>{{ outcome.stats.medianRT===null?'—':Math.round(outcome.stats.medianRT)+' мс' }}</dd>
          <dt>q</dt><dd>{{ Math.round(outcome.q*100) }}%</dd>
          <template v-if="outcome.stats.redCount!==undefined"><dt>Красных слов</dt><dd>{{ outcome.stats.redCount }} · ответ {{ outcome.stats.countAnswer }}</dd></template>
          <dt>Ранг</dt><dd>{{ before.rank }} → {{ saving?'…':after.rank }}</dd>
          <dt>Сложность</dt><dd>{{ before.difficulty }} → {{ saving?'…':after.difficulty }}</dd>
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
