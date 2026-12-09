<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { boardEffectKinds,type BattleEvent, type GameDay } from '../../core'
import { createMatch3Board, playMatch3Move } from '../../engines'
import {
  economyConfig, match3Seed, simulateTowerBattle, towerBoardPlaybackScale,
  type TowerMatch3Move, type prepareTowerBattle,type SaveState,type CabinsFacts,
} from '../../meta'
import type { TowerBattleSettlement, TowerBoardCommand } from '../sync'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
import BattlePortrait from '../campaign/BattlePortrait.vue'
import { useBattleBark } from '../campaign/use-battle-bark'
import '../campaign/battle-bark.css'
import BombTimers from '../campaign/BombTimers.vue'
import BattleStatuses from '../campaign/BattleStatuses.vue'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import Match3Board from './Match3Board.vue'
import { towerTiles } from './board-tiles'
import { artUrl } from '../ship/layout'

const props=defineProps<{
  cabins?:SaveState['cabins'];cabinFacts?:CabinsFacts
  floor:number; day:GameDay
  prepared:NonNullable<ReturnType<typeof prepareTowerBattle>>
  submit:(command:TowerBoardCommand,day:GameDay)=>Promise<TowerBattleSettlement|null>
}>()
const emit=defineEmits<{back:[];again:[]}>()

const {floor,day,prepared}=props
const {bark,dismissBark,showBark}=useBattleBark(()=>props.cabins&&props.cabinFacts?[props.cabins,props.cabinFacts,prepared.receipt.teamA.map(unit=>unit.heroId),prepared.receipt.seed,floor%10===0]:null)
const config=economyConfig.tower.match3
const tick=economyConfig.battle.tickMs
const moves=shallowRef<TowerMatch3Move[]>([])
const initialBoard=createMatch3Board(match3Seed(floor))
let board=initialBoard
const battle=shallowRef(simulateTowerBattle(prepared.receipt,floor,[])!)
const playbackScale=towerBoardPlaybackScale(battle.value.result.durationMs)
const units=ref<Record<string,BattleEvent>>({})
const statuses=ref<Record<string,Record<string,number>>>({})
const statusExpires=ref<Record<string,Record<string,number>>>({})
const hits=ref<Record<string,{label:string;type:'damage'|'heal'|'ult'|'rage'|'shield'|'strike';event:number;until:number;art?:string}>>({})
const screenElapsed=ref(0)
const screenDuration=computed(()=>battle.value.result.durationMs/playbackScale)
const battleElapsed=computed(()=>screenElapsed.value>=screenDuration.value
  ? battle.value.result.durationMs : screenElapsed.value*playbackScale)
const hidden=ref(false)
const help=ref(false)
const paused=computed(()=>hidden.value||help.value)
const helpKey='cs_tower_board_help'
function toggleHelp(value:boolean){
  help.value=value
  lastFrame=globalThis.performance.now()
  if(!value){
    try{globalThis.localStorage.setItem(helpKey,'1')}catch{ /* Storage may be unavailable. */ }
  }
}
const phase=ref<'playing'|'sending'|'retry'|'settled'>('playing')
const settlement=shallowRef<TowerBattleSettlement|null>(null)
const receipt=computed(()=>settlement.value?.lastBattle)
const tileMeters=computed(()=>boardEffectKinds.map((kind,index)=>({
  ...towerTiles[index]!,kind,cap:config.tiles[kind].cap,
  total:battle.value.receipt.boardEffects?.filter(effect=>effect.kind===kind).reduce((sum,effect)=>sum+effect.amount,0)??0,
})))
const effectArt={rage:'tile-rage',shield:'tile-shield',heal:'tile-heal',strike:'tile-meteor'} as const
const consolation=config.consolation
const tileAmount={format:formatDecimal}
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
    if(event.targetId&&event.status){
      const active=statuses.value[event.targetId]??= {}
      if(event.type==='status-add'){active[event.status]=event.stacks??1;if(event.expiresAtMs!==undefined)(statusExpires.value[event.targetId]??={})[event.status]=event.expiresAtMs}
      if(event.type==='status-remove'){delete active[event.status];if(statusExpires.value[event.targetId])delete statusExpires.value[event.targetId]![event.status]}
    }
    if(event.targetId&&event.hp!==undefined)units.value[event.targetId]=event
    if(event.targetId&&event.boardEffect&&event.boardEffect!=='energy'){
      const effect=event.boardEffect
      const label=effect==='heal'?'+'+formatInteger(event.amount??0):towerTiles[boardEffectKinds.indexOf(effect)]!.label
      hits.value[event.targetId]={label,type:effect,event:cursor,until:screenElapsed.value+700,art:effectArt[effect]}
    }else if(event.sourceId&&event.type==='ult'){
      hits.value[event.sourceId]={label:'Ульта',type:'ult',event:cursor,until:screenElapsed.value+1000}
    }else if(event.targetId&&(event.type==='damage'||event.type==='heal')&&(event.amount??0)>0){
      const sign=event.type==='damage'?'−':'+'
      if(hits.value[event.targetId]?.type!=='ult'||hits.value[event.targetId]!.until<=screenElapsed.value)
        hits.value[event.targetId]={label:sign+formatInteger(event.amount!),type:event.type,event:cursor,until:screenElapsed.value+700}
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
  if(tileMeters.value.some((tile,index)=>tile.total<tile.cap&&swapped.collected[index]!>0)){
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
  hidden.value=document.hidden
  lastFrame=globalThis.performance.now()
}
onMounted(()=>{
  showBark()
  try{help.value=globalThis.localStorage.getItem(helpKey)!=='1'}catch{help.value=true}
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
      <button v-if="phase==='playing'" type="button" class="screen-back rift-help-button" aria-label="Правила поля" @click="toggleHelp(true)">?</button>
      <span class="rift-clock">{{ formatDecimal((Math.min(screenElapsed,screenDuration)/1000)) }} с</span>
    </ScreenHeader>
    <div class="rift-combat" aria-label="Ход боя">
      <div v-for="(team,index) in [prepared.receipt.teamB,prepared.receipt.teamA]" :key="index" class="rift-team" :aria-label="index===0?'Противники':'Экипаж'">
        <div v-for="unit in team" :key="unit.id" class="rift-unit" :class="{fallen:units[unit.id]?.hp===0,exiled:!!statuses[unit.id]?.exile}">
          <div class="rift-face"><BattlePortrait :unit="unit" :enemy="index===0" /><BombTimers :statuses="statuses[unit.id]" :expires="statusExpires[unit.id]" :now-ms="battleElapsed" /><button v-if="index===1&&bark?.heroId===unit.heroId" class="battle-bark" :data-mood="bark.mood" :aria-label="'Скрыть реплику: '+bark.text" @click="dismissBark">{{ bark.text }}</button></div>
          <span v-if="hits[unit.id]&&hits[unit.id]!.until>screenElapsed" :key="hits[unit.id]!.event" class="rift-hit" :class="hits[unit.id]!.type">
            <img v-if="hits[unit.id]!.art" :src="artUrl(hits[unit.id]!.art!)" alt="">
            {{ hits[unit.id]!.label }}
          </span>
          <progress class="rift-hp" aria-label="Здоровье" :value="units[unit.id]?.hp??unit.stats.hp" :max="units[unit.id]?.maxHp??unit.stats.hp" />
          <BattleStatuses class="rift-statuses" :statuses="statuses[unit.id]" :expires="statusExpires[unit.id]" :now-ms="battleElapsed" />
          <progress class="rift-energy" aria-label="Энергия бойца" :value="units[unit.id]?.energy??0" max="100" />
        </div>
      </div>
    </div>
    <template v-if="phase==='playing'">
      <div class="rift-collected">
        <div class="rift-meters">
          <label v-for="tile in tileMeters" :key="tile.kind" :title="tile.label" :aria-label="tile.label">
            <img :src="artUrl(tile.art)" alt=""><progress :value="tile.total" :max="tile.cap" :aria-label="tile.label" />
            <span>{{ tileAmount.format(tile.total) }}/{{ tileAmount.format(tile.cap) }}</span>
          </label>
        </div>
        <p v-if="paused" role="status">Пауза</p>
        <p v-else-if="ending" role="status">Бой завершается</p>
        <p v-else-if="locked" role="status">Лимит ходов исчерпан</p>
      </div>
      <Match3Board :initial="initialBoard.cells" :tiles="towerTiles" :disabled="locked" :move="move" />
      <div v-if="help" class="screen-exit-confirm rift-help" role="dialog" aria-modal="true" aria-label="Боевые плитки">
        <h3>Боевые плитки</h3>
        <ul>
          <li v-for="(tile,i) in tileMeters" :key="tile.kind">
            <img :src="artUrl(tile.art)" alt="">
            <span><strong>{{ tile.label }}</strong> · {{ [
              '+'+tileAmount.format(config.tiles.energy.perTile)+' энергии всем живым',
              '+'+tileAmount.format(config.tiles.rage.perTile)+'% атаки до конца боя',
              'щит '+tileAmount.format(config.tiles.shield.perTile)+'% макс. HP всем живым',
              '+'+tileAmount.format(config.tiles.heal.perTile)+'% макс. HP самой раненой',
              'урон '+tileAmount.format(config.tiles.strike.perTile)+'% макс. HP всем врагам',
            ][i] }}</span>
          </li>
        </ul>
        <button class="ship-button" @click="toggleHelp(false)">В бой</button>
      </div>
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
          <p>Всего · {{ formatInteger(receipt.reward.credits) }} кредитов · {{ formatInteger(receipt.reward.heroXp) }} опыта · {{ formatInteger(receipt.reward.essence) }} эссенции · {{ formatInteger(receipt.reward.crystals) }} кристаллов</p>
          <p v-if="floor%10===0">+1 билет призыва в Трюм<span v-if="floor%50===0&&floor<300"> · +1 легендарный ящик в Трюм</span></p>
          <EquipmentRewards v-if="settlement" :drops="settlement.equipment.battleDrops" />
        </template>
        <template v-else>
          <template v-if="receipt.reward.crystals">
            <p>Отряд отступил не с пустыми руками · +{{ formatInteger(receipt.reward.crystals) }} 💎</p>
            <p>Утешительный приз {{ settlement?.towerConsolationsToday }}/{{ consolation.dailyLimit }}</p>
          </template>
          <p v-else-if="(settlement?.towerConsolationsToday??0)>=consolation.dailyLimit">Утешительные призы на сегодня закончились</p>
          <p v-else>Сделай {{ consolation.minMoves }} ходов за бой — получишь {{ consolation.crystals }} 💎</p>
          <button class="ship-button" @click="emit('again')">Ещё раз</button>
        </template>
        <button class="ship-button" @click="emit('back')">{{ receipt.firstClear?'Дальше':'Назад' }}</button>
      </template>
    </section>
  </section>
</template>

<style scoped>
.rift-fight {position:relative;display:grid;gap:6px;align-content:start}
.rift-clock {font-size:.8rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.rift-combat {display:grid;gap:4px}
.rift-team {display:flex;justify-content:center;gap:6px}
.rift-unit {position:relative;width:42px;display:grid;gap:2px}
.rift-unit :deep(img) {width:42px;height:36px;object-fit:cover;object-position:50% 32%;border-radius:4px}
.rift-face {position:relative;height:36px}
.rift-unit.fallen {opacity:.38}
.rift-unit.exiled :deep(img) {opacity:.35}
.rift-statuses {font-size:9px;text-align:center;overflow-wrap:anywhere}
.rift-hit {position:absolute;top:8px;inset-inline:0;text-align:center;font-size:.68rem;font-weight:800;color:#ffb0a4;text-shadow:0 1px 2px #000,0 1px 4px #000;animation:rift-hit-in 120ms ease-out}
.rift-hit.heal {color:#a9f3bf}.rift-hit.ult {color:#ffe698}
.rift-hit :deep(img) {position:absolute;width:22px;height:22px;inset:-7px auto auto -5px;object-fit:contain}
.rift-hit.rage {color:#ff9fa8;background:#7c163b88;box-shadow:0 0 13px #fb748a;animation-name:rift-flash}
.rift-hit.shield {color:#a5e9ff;background:#15497d88;box-shadow:0 0 13px #7bd4ff;animation-name:rift-flash}
@keyframes rift-flash {from {opacity:.3;transform:scale(.86)} to {opacity:1;transform:none}}
.rift-hit.strike {color:#ffca89;animation-name:rift-meteor}
@keyframes rift-meteor {from {opacity:0;transform:translate(16px,-18px) scale(1.4)} to {opacity:1;transform:none}}
@keyframes rift-hit-in {from {opacity:.4;transform:translateY(4px)} to {opacity:1;transform:translateY(0)}}
.paused .rift-hit {animation-play-state:paused}
@media (prefers-reduced-motion:reduce) {.rift-hit {animation:none}}
.rift-hp,.rift-energy {display:block;width:100%;height:4px}
.rift-hp {accent-color:#7cdf9b}.rift-energy {accent-color:#f4d888}
.rift-collected {min-height:42px;text-align:center;font-size:.78rem;font-variant-numeric:tabular-nums}
.rift-collected label {display:flex;justify-content:center;align-items:center;gap:8px}
.rift-collected progress {width:90px;height:9px;accent-color:#f4d888}
.rift-collected p {margin:3px 0}
.rift-result .ship-button {margin:6px auto}
.rift-meters {display:flex;justify-content:space-around}
.rift-meters label {display:grid;justify-items:center;gap:1px;font-size:.68rem}
.rift-meters img,.rift-help img {width:25px;height:25px}
.rift-meters progress {width:43px;height:6px}
.rift-help {top:48px;left:0;right:0}
.rift-help h3 {margin:0}
.rift-help ul {display:grid;gap:3px;padding:0;list-style:none}
.rift-help li {display:flex;align-items:center;gap:8px;text-align:left;font-size:.82rem}
</style>
