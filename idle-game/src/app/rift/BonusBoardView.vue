<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import { computed,onBeforeUnmount,onMounted,ref,shallowRef } from 'vue'
import type { GameDay } from '../../core'
import { bonusBoardReward,createBonusBoard,economyConfig,playBonusBoard,
  type BonusBoardCommand,type BonusBoardReward,type TowerMatch3Move,type TrainingZone } from '../../meta'
import { artUrl } from '../ship/layout'
import { zoneNames } from '../training/labels'
import Match3Board from './Match3Board.vue'
import { bonusTiles } from './board-tiles'

const props=defineProps<{day:GameDay;zone:TrainingZone;chapter:number;seed:number;currentDay:GameDay;
  submit:(command:BonusBoardCommand)=>Promise<BonusBoardReward|null>}>()
const emit=defineEmits<{back:[]}>()
const config=economyConfig.bonusBoard
const board=shallowRef(createBonusBoard(props.seed,props.day,props.zone))
const initial=board.value.board.cells
const moves:TowerMatch3Move[]=[]
const elapsed=ref(0),hidden=ref(false),animating=ref(false),confirming=ref(false)
const phase=ref<'playing'|'saving'|'retry'|'done'>('playing')
const settled=shallowRef<BonusBoardReward|null>(null)
const feedback=ref<{ms:number;until:number;move:number}|null>(null)
const reward=computed(()=>settled.value??bonusBoardReward(board.value,props.chapter))
const remaining=computed(()=>Math.max(0,board.value.durationMs-elapsed.value))
const expired=computed(()=>props.currentDay!==props.day)
const paused=computed(()=>hidden.value||animating.value||confirming.value)
const locked=computed(()=>paused.value||expired.value||phase.value!=='playing'||board.value.moves>=config.maxMoves)
const amounts=computed(()=>[(board.value.durationMs-config.baseMs)/1000,reward.value.credits,reward.value.heroXp,reward.value.essence,reward.value.equipXp])
let last=0
let timer:ReturnType<typeof globalThis.setInterval>|undefined
let command:BonusBoardCommand|undefined
let active=true

function advance(){
  const now=globalThis.performance.now(),delta=now-last
  last=now
  if(!active||paused.value||document.hidden||phase.value!=='playing'||expired.value)return
  elapsed.value=Math.min(board.value.durationMs,elapsed.value+delta)
  if(remaining.value<=0)void finish()
}

function move(from:number,to:number){
  advance()
  if(locked.value)return
  const tMs=Math.floor(elapsed.value)
  if(board.value.lastMs!==null&&tMs-board.value.lastMs<config.minMoveGapMs)return
  const entry={from,to,tMs}
  const result=playBonusBoard(board.value,entry)
  if(!result)return null
  const gained=result.state.durationMs-board.value.durationMs
  if(gained>0)feedback.value={ms:gained,until:elapsed.value+700,move:result.state.moves}
  board.value=result.state
  moves.push(entry)
  return result.steps
}

async function finish(){
  if(!active||phase.value==='saving'||phase.value==='done'||(expired.value&&!command))return
  command??={type:'bonus-board',day:props.day,zone:props.zone,moves:[...moves]}
  phase.value='saving'
  try{
    const result=await props.submit(command)
    if(!active)return
    settled.value=result
    phase.value=result?'done':'retry'
  }catch{
    if(active)phase.value='retry'
  }
}

function animate(value:boolean){
  last=globalThis.performance.now()
  animating.value=value
}
function visibility(){
  hidden.value=document.hidden
  last=globalThis.performance.now()
}
function confirm(value:boolean){
  advance()
  confirming.value=value
}
onMounted(()=>{
  visibility()
  timer=globalThis.setInterval(advance,40)
  document.addEventListener('visibilitychange',visibility)
})
onBeforeUnmount(()=>{
  active=false
  globalThis.clearInterval(timer)
  document.removeEventListener('visibilitychange',visibility)
})
</script>

<template>
  <section class="bonus-view">
    <header class="screen-header">
      <button class="screen-back" type="button" aria-label="Назад" @click="phase==='playing'&&!expired?confirm(true):emit('back')">←</button>
      <h2>Бонусная игра · {{ zoneNames[zone].toLowerCase() }}</h2>
    </header>
    <template v-if="phase==='playing'&&!expired">
      <div class="bonus-time">
        <strong>{{ Math.ceil(remaining/1000) }} с</strong>
        <span v-if="feedback&&elapsed<feedback.until" :key="feedback.move" class="bonus-added">+{{ feedback.ms/1000 }} с</span>
      </div>
      <div class="bonus-totals">
        <span v-for="(tile,i) in bonusTiles" :key="tile.art" :aria-label="tile.label">
          <img :src="artUrl(tile.art)" alt="">
          {{ i===0?'+':'' }}{{ (i===0?formatDecimal(amounts[i]!):formatInteger(amounts[i]!)) }}{{ i===0?' с':'' }}
        </span>
      </div>
      <Match3Board :initial="initial" :tiles="bonusTiles" :disabled="locked" :move="move" @animation="animate" />
      <button class="ship-button" :disabled="confirming" @click="finish">Завершить</button>
      <div v-if="confirming" class="screen-exit-confirm" role="alertdialog" aria-label="Подтвердить выход">
        <p>Выйти? Собранное пропадёт, бонусную игру можно начать заново.</p>
        <button class="ship-button" @click="emit('back')">Выйти</button>
        <button class="ship-button" @click="confirm(false)">Продолжить</button>
      </div>
    </template>
    <section v-else class="ship-placeholder">
      <p v-if="phase==='saving'" role="status">Сохраняем награду…</p>
      <template v-else-if="phase==='retry'">
        <p role="status">Сохранение не подтверждено.</p>
        <button class="ship-button" @click="finish">Повторить</button>
      </template>
      <template v-else-if="phase==='done'">
        <h3>Награда за бонусную игру</h3>
        <div class="bonus-totals">
          <span v-for="(tile,i) in bonusTiles.slice(1)" :key="tile.art" :aria-label="tile.label"><img :src="artUrl(tile.art)" alt="">{{ formatInteger(amounts[i+1]!) }}</span>
        </div>
        <button class="ship-button" @click="emit('back')">Готово</button>
      </template>
      <p v-else>Игровой день закончился.</p>
    </section>
  </section>
</template>

<style scoped>
.bonus-view {position:relative;display:grid;gap:8px;align-content:start;text-align:center}
.bonus-time {position:relative;font-size:2rem;font-variant-numeric:tabular-nums}
.bonus-added {position:absolute;margin-left:10px;font-size:1rem;color:#a4ecff;animation:bonus-time-in 160ms ease-out}
.bonus-totals {display:flex;justify-content:space-around;gap:4px;font-size:.78rem}
.bonus-totals span {display:grid;justify-items:center;gap:2px}
.bonus-totals img {width:26px;height:26px}
.bonus-view .ship-button {margin-inline:auto}
.bonus-view .screen-exit-confirm {top:48px}
@keyframes bonus-time-in {from {opacity:0;transform:translateY(5px)} to {opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce) {.bonus-added {animation:none}}
</style>
