<script setup lang="ts">
import { formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,nextTick,ref,shallowRef } from 'vue'
import { nbackEngine,nbackDistance,nbackActiveChannels,nbackRankNames,nbackLetters,nbackColors,type NbackChannel,type NbackEvent,type NbackRound,type NbackStats,type BrainResult } from '../../engines'
import { practiceSeed, type PracticeRound } from '../../meta'
import { useTrainerSession } from './useTrainerSession'
import BrainRules from './BrainRules.vue'
import RankCelebration from './RankCelebration.vue'
import { useNbackSpeech } from './nback-speech'
import './nback.css'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[];complete:[round:PracticeRound]}>()
const {available:speechAvailable,enabled:speechEnabled,speak,cancel}=useNbackSpeech()
const round=shallowRef<NbackRound|null>(null),index=ref(0),shown=ref(false),pressed=ref<NbackChannel[]>([])
const result=shallowRef<BrainResult<NbackStats>|null>(null)
const labels:Record<NbackChannel,string>={position:'Место',letter:'Буква',color:'Цвет'}
const reminder:Record<NbackChannel,string>={position:'позиция',letter:'буква',color:'цвет'}
const colorNames=['синий','оранжевый','бирюзовый','розовый','жёлтый','фиолетовый']
const rankName=(rank:number)=>nbackRankNames[rank-1]??nbackRankNames[0]
const rulesN=computed(()=>nbackDistance(progress.value.rank,progress.value.difficulty))
const rulesChannels=computed(()=>nbackActiveChannels(progress.value.rank))
const stimulus=computed(()=>shown.value?round.value?.stimuli[index.value]:undefined)
let events:NbackEvent[]=[],onset=0,ready=false
const session=useTrainerSession('nback',()=>props.submitRound,round=>emit('complete',round),['playing'],()=>{ready=false;shown.value=false;cancel()})
const {phase,progress,before,after,saving,saveError,now}=session
function stop(){session.clearTimers();ready=false;shown.value=false;cancel()}
function start(){
  const state=session.begin()
  if(!state)return
  events=[];result.value=null
  round.value=nbackEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
  session.captureDay()
  index.value=0;phase.value='playing'
  if(session.interruptIfHidden())return
  void present(session.generation)
}
async function present(token:number){
  const current=round.value
  if(!current||token!==session.generation||phase.value!=='playing')return
  ready=false;pressed.value=[];shown.value=true
  await nextTick()
  if(token!==session.generation||phase.value!=='playing')return
  onset=now();if(index.value===0)session.startClock(onset)
  events.push({type:'stimulus',index:index.value,atMs:onset})
  ready=true
  if(current.channels.includes('letter'))speak(nbackLetters[current.stimuli[index.value]!.letter]!)
  session.timeout('hide',()=>{if(token===session.generation)shown.value=false},current.showMs)
  session.timeout('step',()=>{
    if(token!==session.generation||phase.value!=='playing')return
    ready=false;shown.value=false
    if(index.value+1>=current.stimuli.length){void finish(token);return}
    index.value++;void present(token)
  },current.intervalMs)
}
function answer(channel:NbackChannel){
  const current=round.value
  if(!ready||!current||phase.value!=='playing'||index.value<current.n||pressed.value.includes(channel))return
  const atMs=now()
  if(atMs-onset>=current.intervalMs)return
  pressed.value=[...pressed.value,channel]
  events.push({type:'answer',index:index.value,channel,atMs})
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==session.generation||phase.value!=='playing')return
  stop();result.value=nbackEngine.result(current,events)
  await session.finish(token,current,result.value)
}
</script>
<template>
  <section class="brain-field nback-field" aria-label="N-Back">
    <ScreenHeader title="N-Back" :disabled="saving" :confirm-exit="!['rules','result','interrupted'].includes(phase)" @back="emit('back')" />
    <slot name="header-extra" />
    <BrainRules v-if="phase==='rules'" game="nback" :rank="progress.rank" :rank-name="rankName(progress.rank)"
      :rule="'Жми кнопку, если сейчас то же, что было '+rulesN+' шагов назад. Каналы: '+rulesChannels.map(c=>reminder[c]).join(', ')+'.'" @start="start()">
      <p>Пример при N = 2:</p>
      <div class="nback-example">
        <div v-for="(cell,k) in [0,4,0]" :key="k" class="nback-mini">
          <span v-for="j in 9" :key="j" :class="{active:j-1===cell}">{{ j-1===cell?['Б','К','Б'][k]:'' }}</span>
        </div>
      </div>
      <p>На третьем шаге жми «Место» и, если активен, «Буква». На втором — ничего.</p>
      <p v-if="progress.rank>=4" class="ship-small">Ловушки: совпадение на N−1 или N+1 шагах не является целью, если нет совпадения ровно через N.</p>
      <div v-if="rulesChannels.includes('color')" class="nback-palette" aria-label="Цвета">
        <span v-for="(color,k) in nbackColors" :key="color"><i :style="{background:'var(--memory-'+color+')'}"/>{{ colorNames[k] }}</span>
      </div>
      <label v-if="speechAvailable" class="nback-setting"><input v-model="speechEnabled" type="checkbox"> Озвучивать буквы</label>
    </BrainRules>
    <template v-else-if="phase==='playing'&&round">
      <p class="ship-small brain-reminder">N-Back · {{ rankName(round.rank) }}</p>
      <p class="ship-small brain-reminder">N = {{ round.n }}: {{ round.channels.map(c=>reminder[c]).join(', ') }}</p>
      <p class="ship-small">{{ index+1 }} / {{ round.stimuli.length }} <span v-if="index<round.n"> · Запоминай</span></p>
      <div class="nback-grid" aria-label="Поле 3 на 3">
        <div v-for="cell in 9" :key="cell" class="nback-cell" :class="{active:stimulus?.position===cell-1}"
          :style="stimulus?.position===cell-1&&round.channels.includes('color')?{background:'var(--memory-'+nbackColors[stimulus.color]+')'}:undefined">
          <span v-if="stimulus?.position===cell-1&&round.channels.includes('letter')">{{ nbackLetters[stimulus.letter] }}</span>
        </div>
      </div>
      <div class="nback-actions">
        <button v-for="channel in round.channels" :key="channel" type="button" class="ship-button nback-answer" :class="{pressed:pressed.includes(channel)}"
          :disabled="index<round.n" @pointerdown.prevent="answer(channel)">{{ labels[channel] }}</button>
      </div>
    </template>
    <template v-else-if="phase==='interrupted'">
      <div class="brain-center"><h3>Раунд прерван</h3></div>
      <button class="ship-button" @click="phase='rules'">Ещё раз</button>
      
    </template>
    <template v-else-if="phase==='result'&&result&&round">
      <section class="ship-placeholder nback-result">
        <h3>Результат</h3>
        <RankCelebration v-if="after.rank>before.rank" :rank="after.rank" :mode-name="rankName(after.rank)" />
        <div v-for="channel in round.channels" :key="channel">
          <h4>{{ labels[channel] }}</h4>
          <dl class="ship-feed">
            <dt>Попадания</dt><dd>{{ result.stats.channels[channel]?.hits }}</dd>
            <dt>Пропуски</dt><dd>{{ result.stats.channels[channel]?.misses }}</dd>
            <dt>Ложные нажатия</dt><dd>{{ result.stats.channels[channel]?.falseAlarms }}</dd>
          </dl>
        </div>
        <dl class="ship-feed">
          <dt>q</dt><dd>{{ formatDecimal(result.q*100) }}%</dd>
          <dt>Ранг</dt><dd>{{ before.rank }} → {{ saving?'…':after.rank }}</dd>
          <dt>Сложность</dt><dd>{{ before.difficulty }} → {{ saving?'…':after.difficulty }}</dd>
        </dl>
        <p v-if="!result.passedAntiAfk">Не пройдена проверка участия.</p>
        <p v-if="saveError" role="alert">Не удалось сохранить раунд.</p>
      </section>
      <div class="ship-actions">
        <button class="ship-button" :disabled="saving" @click="phase='rules'">Ещё раз</button>
        
      </div>
    </template>
  </section>
</template>
