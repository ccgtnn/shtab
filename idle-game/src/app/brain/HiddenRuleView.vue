<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { nextTick,ref,shallowRef } from 'vue'
import { hiddenEngine,projectHiddenRule,hiddenRankNames,HIDDEN_TURNS,type HiddenRound,type HiddenEvent,type HiddenProjection,type HiddenStats,type BrainResult,type ProceduralFace } from '../../engines'
import { practiceSeed, type PracticeRound } from '../../meta'
import { useTrainerSession } from './useTrainerSession'
import BrainRules from './BrainRules.vue'
import RankCelebration from './RankCelebration.vue'
import MemoryFace from './MemoryFace.vue'
import './hiddenrule.css'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[];complete:[round:PracticeRound]}>()
const round=shallowRef<HiddenRound|null>(null),projection=shallowRef<HiddenProjection|null>(null)
const result=shallowRef<BrainResult<HiddenStats>|null>(null)
const shownCard=shallowRef<ProceduralFace|null>(null),feedback=ref<boolean|null>(null),step=ref(0),ready=ref(false)
const rule='Найди, по какому признаку подходят карты. Правило иногда меняется — заметь это.'
const rankName=(n:number)=>hiddenRankNames[n-1]??hiddenRankNames[0]
const example:ProceduralFace={shape:'star',color:'blue',pattern:'solid',count:2}
const exampleOther:ProceduralFace={shape:'square',color:'blue',pattern:'outline',count:1}
let events:HiddenEvent[]=[],onset=0
const session=useTrainerSession('hiddenrule',()=>props.submitRound,round=>emit('complete',round),['playing'],()=>{ready.value=false})
const {phase,progress,before,after,saving,saveError,now}=session
function stop(){session.clearTimers();ready.value=false}
function start(){
  const state=session.begin()
  if(!state)return
  events=[];result.value=null
  round.value=hiddenEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
  projection.value=projectHiddenRule(round.value,[])
  session.captureDay()
  phase.value='playing'
  if(session.interruptIfHidden())return
  void present(session.generation)
}
async function present(token:number){
  const current=round.value,p=projection.value
  if(!current||!p||token!==session.generation||phase.value!=='playing')return
  feedback.value=null;shownCard.value=p.card;step.value=p.index
  await nextTick()
  if(token!==session.generation||phase.value!=='playing')return
  onset=now();if(step.value===0)session.startClock(onset)
  events.push({type:'stimulus',index:step.value,atMs:onset})
  ready.value=true
  session.timeout('main',()=>answer(null),current.limitMs)
}
function answer(reference:number|null){
  const current=round.value
  if(!current||!ready.value||phase.value!=='playing')return
  const atMs=now()
  if(reference===null&&atMs-onset<current.limitMs){
    session.timeout('main',()=>answer(null),Math.ceil(current.limitMs-(atMs-onset)));return
  }
  stop()
  events.push({type:'answer',index:step.value,reference,atMs})
  const next=projectHiddenRule(current,events);projection.value=next;feedback.value=next.feedback
  const token=session.generation
  session.timeout('main',()=>{
    if(token!==session.generation||phase.value!=='playing')return
    if(next.ended)void finish(token);else void present(token)
  },300)
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==session.generation||phase.value!=='playing')return
  stop();result.value=hiddenEngine.result(current,events)
  await session.finish(token,current,result.value)
}
</script>
<template>
  <section class="brain-field hidden-field" aria-label="Скрытое правило">
    <ScreenHeader title="Скрытое правило" :disabled="saving" :confirm-exit="!['rules','result','interrupted'].includes(phase)" @back="emit('back')" />
    <slot name="header-extra" />
    <BrainRules v-if="phase==='rules'" game="hiddenrule" :rank="progress.rank" :rank-name="rankName(progress.rank)" :rule="rule" @start="start()">
      <div class="memory-example"><MemoryFace :face="example" uid="hidden-example-1"/><MemoryFace :face="exampleOther" uid="hidden-example-2"/></div>
      <p>Например, эти карты совпадают по цвету.</p>
      <p class="ship-small">Признаки: цвет, форма, количество{{ progress.rank>1?', узор':'' }}. {{ progress.rank>=4?'Иногда ответ не сопровождается подсказкой.':'' }}</p>
    </BrainRules>
    <template v-else-if="phase==='playing'&&round">
      <p class="ship-small brain-reminder">Скрытое правило · {{ rankName(round.rank) }}</p>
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
      <button class="ship-button" @click="phase='rules'">Ещё раз</button>
    </template>
    <template v-else-if="phase==='result'&&result">
      <section class="ship-placeholder">
        <h3>Результат</h3>
        <RankCelebration v-if="after.rank>before.rank" :rank="after.rank" :mode-name="rankName(after.rank)" />
        <dl class="ship-feed">
          <dt>Точность</dt><dd>{{ formatDecimal(result.stats.accuracy*100) }}%</dd>
          <dt>Смены правила пойманы</dt><dd>{{ result.stats.caught }}/{{ result.stats.shifts }}</dd>
          <dt>Персеверативные ошибки</dt><dd>{{ result.stats.perseverativeErrors }}</dd>
          <dt>Пробные промахи (без штрафа)</dt><dd>{{ result.stats.ruleShiftProbes }}</dd>
          <dt>Медианная реакция</dt><dd>{{ result.stats.medianRT===null?'—':formatInteger(result.stats.medianRT)+' мс' }}</dd>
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
