<script setup lang="ts">
import { computed,nextTick,onMounted,onBeforeUnmount,ref,shallowRef } from 'vue'
import { gameDayKeyFallback,towerMove,type TowerState } from '../../core'
import { towerEngine,projectTower,towerRankNames,TOWER_PREVIEW_MS,type TowerRound,type TowerEvent,type TowerProjection,type TowerStats,type BrainResult } from '../../engines'
import { initialProgress,practiceSeed,type PracticeRound } from '../../meta'
import { systemClock } from '../../infra'
import { useGameStore } from '../store'
import BrainRules from './BrainRules.vue'
import RankCelebration from './RankCelebration.vue'
import TowerBoard from './TowerBoard.vue'
import './tower.css'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[]}>(),game=useGameStore()
const progress=computed(()=>game.view.state?.brain.tower??initialProgress())
const phase=ref<'rules'|'playing'|'result'|'interrupted'>('rules')
const round=shallowRef<TowerRound|null>(null),projection=shallowRef<TowerProjection|null>(null),result=shallowRef<BrainResult<TowerStats>|null>(null)
const task=computed(()=>round.value?.tasks[projection.value?.index??0])
const selected=ref<number|null>(null),preview=ref(false),peekVisible=ref(false),between=ref(false),ready=ref(false)
const before=ref(initialProgress()),after=ref(initialProgress()),saving=ref(false),saveError=ref(false)
const rankName=(rank:number)=>towerRankNames[rank-1]??towerRankNames[0]
const rule=computed(()=>progress.value.rank===5?'На половине задач найди минимальное число ходов в уме, на остальных запомни цель за 4 секунды.':progress.value.rank===4?'Запомни цель за 4 секунды. Подсмотр снижает качество задачи на 30%.':'Переноси верхний шар с одного штыря на другой, чтобы получить цель. Учитывай вместимость штырей.')
const example:TowerState=[['red','blue'],['yellow'],[]]
let events:TowerEvent[]=[],day='',generation=0
let timer:ReturnType<typeof globalThis.setTimeout>|undefined
const now=()=>globalThis.performance.now()
function stop(){if(timer!==undefined)globalThis.clearTimeout(timer);timer=undefined;ready.value=false;preview.value=false;peekVisible.value=false}
function interrupt(){if(phase.value==='playing'){generation++;stop();phase.value='interrupted'}}
function visibility(){if(document.visibilityState==='hidden')interrupt()}
function start(){
  const state=game.view.state
  if(!state||game.view.blocked||saving.value)return
  stop();generation++;events=[];result.value=null;saveError.value=false
  before.value={...progress.value};after.value={...before.value}
  round.value=towerEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
  projection.value=projectTower(round.value,events)
  day=game.view.feed?.today.day??gameDayKeyFallback(systemClock.nowMs())
  phase.value='playing'
  if(document.visibilityState==='hidden'){interrupt();return}
  void present()
}
async function present(){
  const p=projection.value,t=task.value,r=round.value,token=generation
  if(!p||!t||!r||phase.value!=='playing'||p.startedAt!==null)return
  stop();between.value=false;selected.value=null;preview.value=t.mode==='memory'
  await nextTick()
  if(token!==generation||phase.value!=='playing')return
  events.push({type:'start',index:p.index,atMs:now()});projection.value=projectTower(r,events)
  if(preview.value)timer=globalThis.setTimeout(()=>{if(token===generation){preview.value=false;ready.value=true}},TOWER_PREVIEW_MS)
  else ready.value=true
}
function append(event:TowerEvent){
  const r=round.value,p=projection.value
  if(!r||!p||!ready.value||phase.value!=='playing')return
  events.push(event);const next=projectTower(r,events);projection.value=next
  if(next.index!==p.index){stop();selected.value=null;between.value=true}
}
function peg(index:number){
  const r=round.value,p=projection.value
  if(!r||!p||!ready.value||task.value?.mode==='mental')return
  if(selected.value===null){if(p.board[index]?.length)selected.value=index;return}
  const from=selected.value;selected.value=null
  if(towerMove(p.board,r.capacity,from,index))append({type:'move',index:p.index,from,to:index,atMs:now()})
}
function peek(){
  const p=projection.value
  if(!p||!ready.value||task.value?.mode!=='memory')return
  append({type:'peek',index:p.index,atMs:now()})
  if(!projection.value?.peeked)return
  peekVisible.value=true
  if(timer!==undefined)globalThis.clearTimeout(timer)
  const token=generation
  timer=globalThis.setTimeout(()=>{if(token===generation)peekVisible.value=false},TOWER_PREVIEW_MS)
}
function guess(value:number){
  if(projection.value)append({type:'guess',index:projection.value.index,value,atMs:now()})
}
async function next(){
  const r=round.value,p=projection.value,token=generation
  if(!r||!p||!between.value)return
  if(!p.ended){void present();return}
  result.value=towerEngine.result(r,events);phase.value='result';saving.value=true;between.value=false
  const out=result.value
  const practice:PracticeRound={rank:r.rank,difficulty:r.difficulty,q:out.q,passedAntiAfk:out.passedAntiAfk,durationMs:Math.max(1,Math.round(out.stats.durationMs)),interrupted:false}
  const saved=await (props.submitRound?props.submitRound(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:'tower',round:practice}))
  if(token!==generation)return
  after.value={...progress.value};saveError.value=!saved;saving.value=false
}
onMounted(()=>document.addEventListener('visibilitychange',visibility))
onBeforeUnmount(()=>{generation++;stop();document.removeEventListener('visibilitychange',visibility)})
</script>
<template>
  <section class="brain-field tower-field" aria-label="Башня">
    <BrainRules v-if="phase==='rules'" game="tower" title="Башня" :rank="progress.rank" :rank-name="rankName(progress.rank)" :rule="rule" @start="start()" @back="emit('back')">
      <TowerBoard :board="example" :capacity="[3,2,1]" mini/>
      <p>Тапни по штырю с шаром, затем по свободному месту другого штыря. Шесть задач; чем ближе к оптимуму, тем выше q.</p>
    </BrainRules>
    <template v-else-if="phase==='playing'&&round&&projection">
      <h2>Башня · задача {{ Math.min(projection.index+1,round.tasks.length) }}/{{ round.tasks.length }}</h2>
      <template v-if="between">
        <div class="ship-placeholder"><h3>{{ projection.results.at(-1)?.solved?'Решено!':'Задача не решена' }}</h3>
          <p>Оптимум: {{ projection.results.at(-1)?.optimal }} · q {{ Math.round((projection.results.at(-1)?.q??0)*100) }}%</p>
        </div>
        <button class="ship-button" @click="next">{{ projection.ended?'Итог':'Следующая задача' }}</button>
      </template>
      <template v-else-if="task">
        <p class="ship-small">{{ task.mode==='mental'?'Реши в уме':preview?'Запомни цель':'Достигни цели за минимум ходов' }}</p>
        <section class="tower-target">
          <strong>Цель</strong>
          <TowerBoard v-if="task.mode!=='memory'||preview||peekVisible" :board="task.goal" :capacity="round.capacity" mini/>
          <div v-else class="tower-hidden-target">Цель скрыта</div>
        </section>
        <button v-if="task.mode==='memory'&&!preview" class="ship-button" :disabled="!ready" @click="peek">Подсмотреть{{ projection.peeked?' (−30% учтено)':' (−30%)' }}</button>
        <TowerBoard :board="projection.board" :capacity="round.capacity" :selected="selected" :interactive="ready&&task.mode!=='mental'" @peg="peg"/>
        <template v-if="task.mode==='mental'">
          <p>Сколько ходов нужно минимум?</p>
          <div class="brain-buttons"><button v-for="value in task.options" :key="value" class="ship-button" :disabled="!ready" @click="guess(value)">{{ value }}</button></div>
        </template>
        <p v-else>Ходы: {{ projection.moves }} · осталось {{ task.optimal+3-projection.moves }}</p>
      </template>
    </template>
    <template v-else-if="phase==='interrupted'"><div class="brain-center">Раунд прерван</div><button class="ship-button" @click="phase='rules'">Ещё раз</button><button class="ship-button" @click="emit('back')">Назад</button></template>
    <template v-else-if="phase==='result'&&result">
      <section class="ship-placeholder">
        <h3>Результат</h3>
        <RankCelebration v-if="after.rank>before.rank" :rank="after.rank" :mode-name="rankName(after.rank)" />
        <dl class="ship-feed"><dt>Решено</dt><dd>{{ result.stats.solved }}/6</dd><dt>q</dt><dd>{{ Math.round(result.q*100) }}%</dd><dt>Ранг</dt><dd>{{ before.rank }} → {{ saving?'…':after.rank }}</dd><dt>Сложность</dt><dd>{{ before.difficulty }} → {{ saving?'…':after.difficulty }}</dd></dl>
        <p v-if="saveError" role="alert">Не удалось сохранить раунд.</p>
      </section>
      <div class="ship-actions"><button class="ship-button" :disabled="saving" @click="phase='rules'">Ещё раз</button><button class="ship-button" :disabled="saving" @click="emit('back')">Назад</button></div>
    </template>
  </section>
</template>
