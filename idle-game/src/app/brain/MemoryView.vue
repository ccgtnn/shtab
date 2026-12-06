<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref,shallowRef } from 'vue'
import { gameDayKeyFallback } from '../../core'
import { memoryEngine,projectMemory,memoryRankNames,type MemoryEvent,type MemoryRound,type MemoryProjection,type MemoryStats,type BrainResult,type CardFace } from '../../engines'
import { initialProgress,practiceSeed, type PracticeRound } from '../../meta'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import BrainRules from './BrainRules.vue'
import RankCelebration from './RankCelebration.vue'
import MemoryFace from './MemoryFace.vue'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[]}>(),game=useGameStore()
const progress=computed(()=>game.view.state?.brain.memory??initialProgress())
const phase=ref<'rules'|'preview'|'playing'|'result'|'interrupted'>('rules')
const round=shallowRef<MemoryRound|null>(null), projection=shallowRef<MemoryProjection|null>(null)
const result=shallowRef<BrainResult<MemoryStats>|null>(null)
const before=ref(initialProgress()),after=ref(initialProgress()),saving=ref(false),saveError=ref(false)
const elapsed=ref(0), previewLeft=ref(0)
const rules=['Найди одинаковые пары.','Найди пару с одинаковой формой и количеством, но разными цветом и узором.','Найди три одинаковые карты.','Найди пары. После промаха две закрытые карты меняются местами.','Запомни открытое поле. Найди пары, не превышая лимит промахов.']
const rank=computed(()=>phase.value==='rules'?progress.value.rank:before.value.rank)
const rule=computed(()=>rules[rank.value-1]??rules[0])
const rankName=(n:number)=>memoryRankNames[n-1]??memoryRankNames[0]
const example:CardFace={shape:'star',color:'blue',pattern:'solid',count:2}
const exampleOther:CardFace={...example,color:'orange',pattern:'stripe'}
let events:MemoryEvent[]=[],started=0,previewEnd=0,day='',generation=0,lockedUntil=0
let timer:ReturnType<typeof globalThis.setInterval>|undefined
const now=()=>globalThis.performance.now()
function stop(){if(timer!==undefined)globalThis.clearInterval(timer);timer=undefined}
function interrupt(){
  if(phase.value!=='playing'&&phase.value!=='preview')return
  generation++;stop();phase.value='interrupted'
}
function visibility(){if(document.visibilityState==='hidden')interrupt()}
function start(){
  const state=game.view.state
  if(!state||game.view.blocked||saving.value)return
  stop();generation++;events=[];elapsed.value=0;lockedUntil=0;result.value=null;saveError.value=false
  before.value={...progress.value};after.value={...before.value}
  const current=memoryEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
  round.value=current;projection.value=projectMemory(current,[])
  day=game.view.feed?.today.day??gameDayKeyFallback(systemClock.nowMs())
  phase.value=current.previewMs?'preview':'playing'
  started=now();previewEnd=started+current.previewMs;previewLeft.value=current.previewMs
  if(document.visibilityState==='hidden'){interrupt();return}
  timer=globalThis.setInterval(tick,80)
}
function tick(){
  const current=round.value,p=projection.value
  if(!current||!p)return
  if(phase.value==='preview'){
    previewLeft.value=Math.max(0,previewEnd-now())
    if(previewLeft.value===0){started=now();phase.value='playing'}
    return
  }
  if(phase.value!=='playing')return
  elapsed.value=Math.max(0,now()-started)
  if(elapsed.value>=current.limitMs||(p.closeAt!==null&&elapsed.value>=p.closeAt))update({type:'tick',atMs:elapsed.value})
}
function flip(index:number){
  if(phase.value!=='playing'||now()<lockedUntil)return
  const current=round.value,p=projection.value
  if(!current||!p||p.closeAt!==null)return
  update({type:'flip',index,atMs:Math.max(0,now()-started)})
}
function update(event:MemoryEvent){
  const current=round.value
  if(!current)return
  events.push(event)
  const prev=projection.value?.swaps.length??0
  const next=projectMemory(current,events);projection.value=next
  if(next.swaps.length>prev)lockedUntil=now()+250
  if(next.ended)void finish(generation)
}
async function finish(token:number){
  const current=round.value
  if(!current||token!==generation||phase.value!=='playing')return
  stop();result.value=memoryEngine.result(current,events);phase.value='result';saving.value=true
  const out=result.value
  const practice:PracticeRound={rank:current.rank,difficulty:current.difficulty,q:out.q,passedAntiAfk:out.passedAntiAfk,durationMs:Math.max(1,Math.round(out.stats.durationMs)),interrupted:false}
  const saved=await (props.submitRound?props.submitRound(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:'memory',round:practice}))
  if(token!==generation)return
  saveError.value=!saved;after.value={...progress.value};saving.value=false
}
function opened(id:number){return phase.value==='preview'||!!projection.value?.open.includes(id)||!!projection.value?.found.includes(id)}
onMounted(()=>document.addEventListener('visibilitychange',visibility))
onBeforeUnmount(()=>{generation++;stop();document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
  <section class="brain-field memory-field" aria-label="Мемори">
    <BrainRules v-if="phase==='rules'" game="memory" title="Мемори" :rank="rank" :rank-name="rankName(rank)" :rule="rule!" @start="start()" @back="emit('back')">
      <div class="memory-example">
        <MemoryFace :face="example" uid="example-1"/>
        <MemoryFace :face="rank===2?exampleOther:example" uid="example-2"/>
        <MemoryFace v-if="rank===3" :face="example" uid="example-3"/>
      </div>
    </BrainRules>
    <template v-else-if="(phase==='playing'||phase==='preview')&&round&&projection">
      <h2>Мемори · {{ rankName(rank) }}</h2>
      <p class="ship-small brain-reminder">{{ rule }}</p>
      <div class="memory-hud">
        <span>{{ projection.stats.found }}/{{ projection.stats.total }}</span>
        <span>{{ phase==='preview'?'Запомни: '+(previewLeft/1000).toFixed(1)+' с':Math.max(0,Math.ceil((round.limitMs-elapsed)/1000))+' с' }}</span>
        <span v-if="round.maxErrors!==null">Промахи: {{ projection.stats.errors }}/{{ round.maxErrors }}</span>
      </div>
      <TransitionGroup name="memory-swap" tag="div" class="memory-grid" :style="{'--memory-columns':round.columns,'--memory-aspect':round.columns/round.rows}">
        <button v-for="(card,index) in projection.board" :key="card.id" class="memory-card" type="button"
          :class="{flipped:opened(card.id),found:projection.found.includes(card.id)}" :aria-label="'Карта '+(index+1)"
          :disabled="phase==='preview'||projection.found.includes(card.id)" @pointerdown.prevent="flip(index)">
          <span class="memory-inner">
            <span class="memory-back">?</span>
            <span class="memory-front"><MemoryFace :face="card.face" :uid="'card-'+card.id"/></span>
          </span>
        </button>
      </TransitionGroup>
    </template>
    <template v-else-if="phase==='interrupted'">
      <div class="brain-center"><h3>Раунд прерван</h3></div>
      <button class="ship-button" @click="phase='rules'">Ещё раз</button><button class="ship-button" @click="emit('back')">Назад</button>
    </template>
    <template v-else-if="result">
      <section class="ship-placeholder">
        <h3>Результат</h3>
        <RankCelebration v-if="after.rank>before.rank" :rank="after.rank" :mode-name="rankName(after.rank)" />
        <dl class="ship-feed">
          <dt>Найдено</dt><dd>{{ result.stats.found }}/{{ result.stats.total }}</dd>
          <dt>Ошибки памяти</dt><dd>{{ result.stats.memoryErrors }}</dd>
          <dt>Время</dt><dd>{{ (result.stats.durationMs/1000).toFixed(1) }} с</dd>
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
