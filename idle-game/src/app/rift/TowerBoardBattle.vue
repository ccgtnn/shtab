<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { type BattleEvent, type GameDay } from '../../core'
import { createMatch3Board, playMatch3Move } from '../../engines'
import {
  economyConfig, match3Rewards, match3Seed, simulateTowerBattle, towerBoardPlaybackScale,
  type TowerMatch3Move, type prepareTowerBattle,
} from '../../meta'
import type { TowerBattleSettlement, TowerBoardCommand } from '../sync'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
import BattlePortrait from '../campaign/BattlePortrait.vue'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import Match3Board from './Match3Board.vue'

const props=defineProps<{
  floor:number; day:GameDay; chapter:number
  prepared:NonNullable<ReturnType<typeof prepareTowerBattle>>
  submit:(command:TowerBoardCommand,day:GameDay)=>Promise<TowerBattleSettlement|null>
}>()
const emit=defineEmits<{back:[]}>()

const {floor,day,chapter,prepared}=props
const config=economyConfig.tower.match3
const tick=economyConfig.battle.tickMs
const moves=shallowRef<TowerMatch3Move[]>([])
const initialBoard=createMatch3Board(match3Seed(floor))
let board=initialBoard
const battle=shallowRef(simulateTowerBattle(prepared.receipt,floor,[])!)
const playbackScale=towerBoardPlaybackScale(battle.value.result.durationMs)
const units=ref<Record<string,BattleEvent>>({})
const hits=ref<Record<string,{label:string;type:'damage'|'heal'|'ult';event:number;until:number}>>({})
const screenElapsed=ref(0)
const screenDuration=computed(()=>battle.value.result.durationMs/playbackScale)
const battleElapsed=computed(()=>screenElapsed.value>=screenDuration.value
  ? battle.value.result.durationMs : screenElapsed.value*playbackScale)
const paused=ref(false)
const phase=ref<'playing'|'sending'|'retry'|'settled'>('playing')
const settlement=shallowRef<TowerBattleSettlement|null>(null)
const receipt=computed(()=>settlement.value?.lastBattle)
const energy=computed(()=>battle.value.receipt.energyInjections?.reduce((sum,injection)=>sum+injection.amount,0)??0)
const collected=computed(()=>match3Rewards(floor,moves.value,battle.value.result.durationMs,chapter)!)
const moveTime=computed(()=>{
  const last=moves.value.at(-1)
  const nextTick=(Math.floor(battleElapsed.value/tick)+1)*tick
  const afterPrevious=last?Math.ceil((last.tMs+config.minMoveGapMs)/tick)*tick:tick
  return Math.max(nextTick,afterPrevious)
})
const ending=computed(()=>moveTime.value>=battle.value.result.durationMs)
const locked=computed(()=>paused.value||phase.value!=='playing'||ending.value||moves.value.length>=config.maxMoves)
let command:TowerBoardCommand|undefined
let cursor=0
let lastFrame=0
let timer:ReturnType<typeof globalThis.setInterval>|undefined
let active=true

function playEvents(){
  const events=battle.value.result.events
  while(cursor<events.length&&events[cursor]!.tMs<=battleElapsed.value){
    const event=events[cursor++]!
    if(event.targetId&&event.hp!==undefined)units.value[event.targetId]=event
    if(event.sourceId&&event.type==='ult'){
      hits.value[event.sourceId]={label:'Ульта',type:'ult',event:cursor,until:screenElapsed.value+1000}
    }else if(event.targetId&&(event.type==='damage'||event.type==='heal')&&(event.amount??0)>0){
      const sign=event.type==='damage'?'−':'+'
      if(hits.value[event.targetId]?.type!=='ult'||hits.value[event.targetId]!.until<=screenElapsed.value)
        hits.value[event.targetId]={label:sign+Math.round(event.amount!),type:event.type,event:cursor,until:screenElapsed.value+700}
    }
  }
}

async function saveResult(){
  if(!active||phase.value==='sending'||phase.value==='settled')return
  command??={type:'tower-battle',floor,moves:moves.value}
  phase.value='sending'
  try {
    const result=await props.submit(command,day)
    if(!active)return
    settlement.value=result
    phase.value=result?.lastBattle?'settled':'retry'
  } catch {
    if(active)phase.value='retry'
  }
}

function advance(){
  if(!active||paused.value||document.hidden)return
  const now=globalThis.performance.now()
  const nextElapsed=screenElapsed.value+now-lastFrame
  lastFrame=now
  if(phase.value!=='playing'){
    screenElapsed.value=nextElapsed
    if(Object.values(hits.value).every(hit=>hit.until<=nextElapsed))globalThis.clearInterval(timer)
    return
  }
  screenElapsed.value=Math.min(screenDuration.value,nextElapsed)
  playEvents()
  if(screenElapsed.value===screenDuration.value)void saveResult()
}

function move(from:number,to:number){
  advance()
  if(locked.value)return
  const tMs=moveTime.value
  const swapped=playMatch3Move(board,{from,to})
  if(!swapped)return null
  const nextMoves=[...moves.value,{from,to,tMs}]
  if(swapped.collected[0]!>0&&energy.value<config.energyCap){
    const updated=simulateTowerBattle(prepared.receipt,floor,nextMoves)
    if(!updated)return null
    // The new injection is strictly after the playback cursor.
    battle.value=updated
  }
  moves.value=nextMoves
  board=swapped.board
  return swapped.steps
}

function visibility(){
  paused.value=document.hidden
  lastFrame=globalThis.performance.now()
}
onMounted(()=>{
  visibility()
  playEvents()
  document.addEventListener('visibilitychange',visibility)
  timer=globalThis.setInterval(advance,40)
})
onBeforeUnmount(()=>{
  active=false
  globalThis.clearInterval(timer)
  document.removeEventListener('visibilitychange',visibility)
})
</script>

<template>
  <section class="rift-fight" :class="{paused}">
    <ScreenBackdrop art="bg-tower" />
    <ScreenHeader :title="'Башня Разлома · этаж '+floor" @back="emit('back')">
      <span class="rift-clock">{{ (Math.min(screenElapsed,screenDuration)/1000).toFixed(1) }} с</span>
    </ScreenHeader>
    <div class="rift-combat" aria-label="Ход боя">
      <div v-for="(team,index) in [prepared.receipt.teamB,prepared.receipt.teamA]" :key="index" class="rift-team" :aria-label="index===0?'Противники':'Экипаж'">
        <div v-for="unit in team" :key="unit.id" class="rift-unit" :class="{fallen:units[unit.id]?.hp===0}">
          <BattlePortrait :unit="unit" :enemy="index===0" />
          <span v-if="hits[unit.id]&&hits[unit.id]!.until>screenElapsed" :key="hits[unit.id]!.event" class="rift-hit" :class="hits[unit.id]!.type">{{ hits[unit.id]!.label }}</span>
          <progress class="rift-hp" aria-label="Здоровье" :value="units[unit.id]?.hp??unit.stats.hp" :max="units[unit.id]?.maxHp??unit.stats.hp" />
          <progress class="rift-energy" aria-label="Энергия бойца" :value="units[unit.id]?.energy??0" max="100" />
        </div>
      </div>
    </div>
    <template v-if="phase==='playing'">
      <div class="rift-collected">
        <label>Энергия поля {{ energy }}/{{ config.energyCap }} <progress :value="energy" :max="config.energyCap" /></label>
        <p>{{ Number(collected.credits.toFixed(2)) }} кр. · {{ Number(collected.heroXp.toFixed(2)) }} оп. · {{ Number(collected.essence.toFixed(2)) }} эсс. · {{ collected.equipXp }} оп. экип.</p>
        <p v-if="paused" role="status">Пауза</p>
        <p v-else-if="ending" role="status">Бой завершается</p>
        <p v-else-if="locked" role="status">Лимит ходов исчерпан</p>
      </div>
      <Match3Board :initial="initialBoard.cells" :disabled="locked" :move="move" />
    </template>
    <section v-else class="ship-placeholder rift-result">
      <p v-if="phase==='sending'" role="status">Сохраняем итог боя…</p>
      <template v-else-if="phase==='retry'">
        <p role="status">Сохранение боя не подтверждено.</p>
        <button class="ship-button" @click="saveResult">Повторить</button>
      </template>
      <template v-else-if="receipt">
        <h3>{{ receipt.winner==='A'?'Победа':'Поражение' }}</h3>
        <p v-if="receipt.winner==='timeout'">Время вышло.</p>
        <template v-if="receipt.firstClear">
          <p>Всего · {{ Math.floor(receipt.reward.credits) }} кредитов · {{ Math.floor(receipt.reward.heroXp) }} опыта · {{ Math.floor(receipt.reward.essence) }} эссенции · {{ receipt.reward.crystals }} кристаллов</p>
          <p v-if="receipt.boardReward">С поля · {{ Number(receipt.boardReward.credits.toFixed(2)) }} кредитов · {{ Number(receipt.boardReward.heroXp.toFixed(2)) }} опыта · {{ Number(receipt.boardReward.essence.toFixed(2)) }} эссенции · {{ receipt.boardReward.equipXp }} опыта экипировки</p>
          <p v-if="floor%10===0">+1 билет призыва в Трюм<span v-if="floor%50===0&&floor<300"> · +1 легендарный ящик в Трюм</span></p>
          <EquipmentRewards v-if="settlement" :drops="settlement.equipment.battleDrops" />
        </template>
        <p v-else>Наград нет.</p>
        <button class="ship-button" @click="emit('back')">Дальше</button>
      </template>
    </section>
  </section>
</template>

<style scoped>
.rift-fight {display:grid;gap:6px;align-content:start}
.rift-clock {font-size:.8rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.rift-combat {display:grid;gap:4px}
.rift-team {display:flex;justify-content:center;gap:6px}
.rift-unit {position:relative;width:42px;display:grid;gap:2px}
.rift-unit :deep(img) {width:42px;height:36px;object-fit:cover;object-position:50% 32%;border-radius:4px}
.rift-unit.fallen {opacity:.38}
.rift-hit {position:absolute;top:8px;inset-inline:0;text-align:center;font-size:.68rem;font-weight:800;color:#ffb0a4;text-shadow:0 1px 2px #000,0 1px 4px #000;animation:rift-hit-in 120ms ease-out}
.rift-hit.heal {color:#a9f3bf}.rift-hit.ult {color:#ffe698}
@keyframes rift-hit-in {from {opacity:.4;transform:translateY(4px)} to {opacity:1;transform:translateY(0)}}
.paused .rift-hit {animation-play-state:paused}
@media (prefers-reduced-motion:reduce) {.rift-hit {animation:none}}
.rift-hp,.rift-energy {display:block;width:100%;height:4px}
.rift-hp {accent-color:#7cdf9b}.rift-energy {accent-color:#f4d888}
.rift-collected {min-height:42px;text-align:center;font-size:.78rem;font-variant-numeric:tabular-nums}
.rift-collected label {display:flex;justify-content:center;align-items:center;gap:8px}
.rift-collected progress {width:90px;height:9px;accent-color:#f4d888}
.rift-collected p {margin:3px 0}
.rift-result .ship-button {margin-inline:auto}
</style>
