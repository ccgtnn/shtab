<script setup lang="ts">
import { computed,nextTick,onMounted,onBeforeUnmount,ref,shallowRef } from 'vue'
import { gameDayKeyFallback } from '../../core'
import { hiddenEngine,projectHiddenRule,hiddenRankNames,HIDDEN_TURNS,type HiddenRound,type HiddenEvent,type HiddenProjection,type HiddenStats,type BrainResult,type ProceduralFace } from '../../engines'
import { initialProgress,practiceSeed,type PracticeRound } from '../../meta'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import BrainRules from './BrainRules.vue'
import RankCelebration from './RankCelebration.vue'
import MemoryFace from './MemoryFace.vue'
import './hiddenrule.css'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[]}>(),game=useGameStore()
const progress=computed(()=>game.view.state?.brain.hiddenrule??initialProgress())
const phase=ref<'rules'|'playing'|'result'|'interrupted'>('rules')
const round=shallowRef<HiddenRound|null>(null),projection=shallowRef<HiddenProjection|null>(null)
const result=shallowRef<BrainResult<HiddenStats>|null>(null)
const before=ref(initialProgress()),after=ref(initialProgress()),saving=ref(false),saveError=ref(false)
const shownCard=shallowRef<ProceduralFace|null>(null),feedback=ref<boolean|null>(null),step=ref(0),ready=ref(false)
const rule='Найди, по какому признаку подходят карты. Правило иногда меняется — заметь это.'
const rankName=(n:number)=>hiddenRankNames[n-1]??hiddenRankNames[0]
const example:ProceduralFace={shape:'star',color:'blue',pattern:'solid',count:2}
const exampleOther:ProceduralFace={shape:'square',color:'blue',pattern:'outline',count:1}
let events:HiddenEvent[]=[],generation=0,onset=0,started=0,day=''
let timer:ReturnType<typeof globalThis.setTimeout>|undefined
const now=()=>globalThis.performance.now()
function stop(){if(timer!==undefined)globalThis.clearTimeout(timer);timer=undefined;ready.value=false}
function interrupt(){
  if(phase.value!=='playing')return
  generation++;stop();phase.value='interrupted'
}
function visibility(){if(document.visibilityState==='hidden')interrupt()}
function start(){
  const state=game.view.state
  if(!state||game.view.blocked||saving.value)return
  stop();generation++;events=[];result.value=null;saveError.value=false
  before.value={...progress.value};after.value={...before.value}
  round.value=hiddenEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
  projection.value=projectHiddenRule(round.value,[])
  day=game.view.feed?.today.day??gameDayKeyFallback(systemClock.nowMs())
  phase.value='playing'
  if(document.visibilityState==='hidden'){interrupt();return}
  void present(generation)
}
async function present(token:number){
  const current=round.value,p=projection.value
  if(!current||!p||token!==generation||phase.value!=='playing')return
  feedback.value=null;shownCard.value=p.card;step.value=p.index
  await nextTick()
  if(token!==generation||phase.value!=='playing')return
  onset=now();if(step.value===0)started=onset
  events.push({type:'stimulus',index:step.value,atMs:onset})
  ready.value=true
  timer=globalThis.setTimeout(()=>answer(null),current.limitMs)
}
function answer(reference:number|null){
  const current=round.value
  if(!current||!ready.value||phase.value!=='playing')return
  const atMs=now()
  if(reference===null&&atMs-onset<current.limitMs){
    timer=globalThis.setTimeout(()=>answer(null),Math.ceil(current.limitMs-(atMs-onset)));return
  }
  stop()
  events.push({type:'answer',index:step.value,reference,atMs})
  const next=projectHiddenRule(current,events);projection.value=next;feedback.value=next.feedback
  const token=generation
  timer=globalThis.setTimeout(()=>{
    if(token!==generation||phase.value!=='playing')return
    if(next.ended)void finish(token);else void present(token)
  },300)
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==generation||phase.value!=='playing')return
  stop();result.value=hiddenEngine.result(current,events);phase.value='result';saving.value=true
  const out=result.value
  const practice:PracticeRound={rank:current.rank,difficulty:current.difficulty,q:out.q,passedAntiAfk:out.passedAntiAfk,durationMs:Math.max(1,Math.round(now()-started)),interrupted:false}
  const saved=await (props.submitRound?props.submitRound(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:'hiddenrule',round:practice}))
  if(token!==generation)return
  saveError.value=!saved;after.value={...progress.value};saving.value=false
}
onMounted(()=>document.addEventListener('visibilitychange',visibility))
onBeforeUnmount(()=>{generation++;stop();document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
  <section class="brain-field hidden-field" aria-label="Скрытое правило">
    <BrainRules v-if="phase==='rules'" game="hiddenrule" title="Скрытое правило" :rank="progress.rank" :rank-name="rankName(progress.rank)" :rule="rule" @start="start()" @back="emit('back')">
      <div class="memory-example"><MemoryFace :face="example" uid="hidden-example-1"/><MemoryFace :face="exampleOther" uid="hidden-example-2"/></div>
      <p>Например, эти карты совпадают по цвету.</p>
      <p class="ship-small">Признаки: цвет, форма, количество{{ progress.rank>1?', узор':'' }}. {{ progress.rank>=4?'Иногда ответ не сопровождается подсказкой.':'' }}</p>
    </BrainRules>
    <template v-else-if="phase==='playing'&&round">
      <h2>Скрытое правило · {{ rankName(round.rank) }}</h2>
      <p class="ship-small brain-reminder">Найди совпадение. Замечай смену правила.</p>
      <p class="ship-small">{{ step+1 }} / {{ HIDDEN_TURNS }}</p>
      <div class="hidden-references" :style="{'--hidden-columns':round.references.length}">
        <button v-for="(card,index) in round.references" :key="index" type="button" class="hidden-reference" :disabled="!ready" :aria-label="'Эталон '+(index+1)" @pointerdown.prevent="answer(index)">
          <MemoryFace :face="card" :uid="'hidden-ref-'+index"/>
        </button>
      </div>
      <div class="hidden-current">
        <MemoryFace v-if="shownCard" :face="shownCard" uid="hidden-current"/>
        <span class="hidden-feedback" :class="{right:feedback===true,wrong:feedback===false}" role="status">{{ feedback===null?'':feedback?'✓':'✗' }}</span>
      </div>
    </template>
    <template v-else-if="phase==='interrupted'">
      <div class="brain-center"><h3>Раунд прерван</h3></div>
      <button class="ship-button" @click="phase='rules'">Ещё раз</button><button class="ship-button" @click="emit('back')">Назад</button>
    </template>
    <template v-else-if="phase==='result'&&result">
      <section class="ship-placeholder">
        <h3>Результат</h3>
        <RankCelebration v-if="after.rank>before.rank" :rank="after.rank" :mode-name="rankName(after.rank)" />
        <dl class="ship-feed">
          <dt>Точность</dt><dd>{{ Math.round(result.stats.accuracy*100) }}%</dd>
          <dt>Смены правила пойманы</dt><dd>{{ result.stats.caught }}/{{ result.stats.shifts }}</dd>
          <dt>Персеверативные ошибки</dt><dd>{{ result.stats.perseverativeErrors }}</dd>
          <dt>Пробные промахи (без штрафа)</dt><dd>{{ result.stats.ruleShiftProbes }}</dd>
          <dt>Медианная реакция</dt><dd>{{ result.stats.medianRT===null?'—':Math.round(result.stats.medianRT)+' мс' }}</dd>
          <dt>q</dt><dd>{{ Math.round(result.q*100) }}%</dd>
          <dt>Ранг</dt><dd>{{ before.rank }} → {{ saving?'…':after.rank }}</dd>
          <dt>Сложность</dt><dd>{{ before.difficulty }} → {{ saving?'…':after.difficulty }}</dd>
        </dl>
        <p v-if="!result.passedAntiAfk">Не пройдена проверка участия.</p>
        <p v-if="saveError" role="alert">Не удалось сохранить раунд.</p>
      </section>
      <div class="ship-actions">
        <button class="ship-button" :disabled="saving" @click="phase='rules'">Ещё раз</button>
        <button class="ship-button" :disabled="saving" @click="emit('back')">Назад</button>
      </div>
    </template>
  </section>
</template>
