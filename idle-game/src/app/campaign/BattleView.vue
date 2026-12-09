<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,onBeforeUnmount,onMounted,ref,watch,nextTick } from 'vue'
import { cabinScreenFacts,type CabinsFacts,heroDefinition,replayCampaignBattle,type SaveState,type Command } from '../../meta'
import type { CampaignBattleReceipt,CampaignUnit,BattleEvent } from '../../core'
import { artUrl } from '../ship/layout'
import '../training/neurosync.css'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import BattlePortrait from './BattlePortrait.vue'
import BombTimers from './BombTimers.vue'
import BattleStatuses from './BattleStatuses.vue'
import './campaign.css'
import { battleScreenMs } from './battle-screen'
import { useBattleBark } from './use-battle-bark'
import './battle-bark.css'
const props=defineProps<{cabinFacts?:CabinsFacts;tower?:boolean;receipt:CampaignBattleReceipt;state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
defineEmits<{back:[boolean]}>()
const FRAME_MS=40,FLOAT_GROUP_MS=250,FLOAT_VISIBLE_MS=700,ULT_VISIBLE_MS=900
const SPEED_KEY='cs_battle_speed'
type Speed=1|2|4
interface FloatingAmount {kind:'damage'|'heal';amount:number;at:number;key:number;lane:number}
interface VisualUnit {hp:number;maxHp:number;shield:number;energy:number;statuses:Record<string,number>;statusExpires:Record<string,number>;floats:FloatingAmount[];ultUntil:number}
function storedSpeed():Speed {
  try {const value=globalThis.localStorage.getItem(SPEED_KEY);if(value==='2'||value==='4')return Number(value) as Speed}catch{/* Storage can be unavailable. */}
  return 1
}
const {bark,dismissBark,showBark}=useBattleBark(()=>[props.state.cabins,props.cabinFacts??cabinScreenFacts(props.state,null,0),props.receipt.teamA.map(unit=>unit.heroId),props.receipt.seed,props.receipt.stage===20])
const time=ref(0),speed=ref<Speed>(storedSpeed()),done=ref(false),working=ref(false),notice=ref('')
const visuals=ref<Record<string,VisualUnit>>({}),screenTime=ref(0),paused=ref(false)
let events:BattleEvent[]=[],cursor=0,floatKey=0,screenDuration=0,lastNow=0
let timer:ReturnType<typeof globalThis.setInterval>|undefined
const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
const summons=ref<CampaignUnit[]>([])
const all=computed(()=>[...props.receipt.teamA,...props.receipt.teamB,...summons.value])
const name=(u:CampaignUnit)=>u.bossName||heroDefinition(u.heroId)?.name||u.heroId
const rows=computed(()=>[
  {enemy:true,units:props.receipt.teamB.filter(u=>u.position==='back')},
  {enemy:true,units:props.receipt.teamB.filter(u=>u.position==='front')},
  {enemy:false,units:[...props.receipt.teamA,...summons.value].filter(u=>u.position==='front')},
  {enemy:false,units:[...props.receipt.teamA,...summons.value].filter(u=>u.position==='back')},
])
const stop=()=>{if(timer!==undefined)globalThis.clearInterval(timer);timer=undefined}
function apply(event:BattleEvent,at:number,animate:boolean){
  if(event.type==='summon'&&event.targetId){
    if(event.removed)summons.value=summons.value.filter(unit=>unit.id!==event.targetId)
    else if(event.unit){
      const input=event.unit
      summons.value.push({id:event.targetId,heroId:input.heroId!,position:input.position,stats:input.stats,stars:input.stars,level:1,scale:1})
      visuals.value[event.targetId]={hp:event.hp??input.stats.hp,maxHp:event.maxHp??input.stats.hp,shield:event.shield??0,energy:event.energy??100,statuses:{},statusExpires:{},floats:[],ultUntil:0}
    }
  }
  const v=event.targetId?visuals.value[event.targetId]:undefined
  if(v){
    if(event.hp!==undefined)v.hp=event.hp
    if(event.maxHp!==undefined)v.maxHp=event.maxHp
    if(event.shield!==undefined)v.shield=event.shield
    if(event.energy!==undefined)v.energy=event.energy
    if(event.type==='status-add'&&event.status){v.statuses[event.status]=event.stacks??1;if(event.expiresAtMs!==undefined)v.statusExpires[event.status]=event.expiresAtMs}
    if(event.type==='status-remove'&&event.status){delete v.statuses[event.status];delete v.statusExpires[event.status]}
    if(animate&&!reduced()&&(event.type==='damage'||event.type==='heal')&&(event.amount??0)>0){
      const group=v.floats.filter(f=>f.kind===event.type&&at-f.at<=FLOAT_GROUP_MS).at(-1)
      if(group)group.amount+=event.amount!
      else {
        const occupied=new Set(v.floats.filter(f=>at-f.at<FLOAT_VISIBLE_MS).map(f=>f.lane))
        let lane=0;while(occupied.has(lane))lane++
        v.floats.push({kind:event.type,amount:event.amount!,at,key:++floatKey,lane})
      }
    }
  }
  if(animate&&!reduced()&&event.type==='ult'&&event.sourceId&&visuals.value[event.sourceId])visuals.value[event.sourceId]!.ultUntil=at+ULT_VISIBLE_MS
}
function advance(target:number,screenStart:number,rate:number,animate=true){
  const previous=time.value
  time.value=Math.min(props.receipt.durationMs,target)
  // Preserve log order and tMs; map each event to its actual presentation time,
  // including when a delayed callback consumes several events at once.
  while(cursor<events.length&&events[cursor]!.tMs<=time.value){
    const event=events[cursor++]!
    apply(event,screenStart+(rate>0?Math.max(0,event.tMs-previous)/rate:0),animate)
  }
  for(const unit of Object.values(visuals.value))unit.floats=unit.floats.filter(f=>screenTime.value-f.at<FLOAT_VISIBLE_MS)
  if(time.value>=props.receipt.durationMs){done.value=true;stop()}
}
function tick(){
  const now=globalThis.performance.now(),elapsed=Math.max(0,now-lastNow)
  lastNow=now
  if(paused.value||done.value)return
  const start=screenTime.value,rate=props.receipt.durationMs/screenDuration*speed.value
  screenTime.value+=elapsed
  advance(time.value+elapsed*rate,start,rate)
}
function start(){if(!done.value&&!paused.value&&timer===undefined)timer=globalThis.setInterval(tick,FRAME_MS)}
function visibilityChanged(){
  if(document.hidden){tick();paused.value=true;stop()}
  else {paused.value=false;lastNow=globalThis.performance.now();start()}
}
function setSpeed(value:Speed){
  tick() // Settle time at the previous speed before changing the multiplier.
  speed.value=value
  try {globalThis.localStorage.setItem(SPEED_KEY,String(value))}catch{/* Playback still works without storage. */}
}
function reset(){
  summons.value=[];stop();cursor=0;time.value=0;screenTime.value=0;done.value=false;notice.value=''
  paused.value=document.hidden;lastNow=globalThis.performance.now()
  visuals.value=Object.fromEntries(all.value.map(u=>[u.id,{hp:u.stats.hp,maxHp:u.stats.hp,shield:0,energy:0,statuses:{},statusExpires:{},floats:[],ultUntil:0}]))
  const result=replayCampaignBattle(props.receipt)
  if(result.winner!==props.receipt.winner||result.durationMs!==props.receipt.durationMs){events=[];done.value=true;notice.value='Доступен сохранённый итог боя.';return}
  events=result.events;screenDuration=battleScreenMs(events);advance(0,0,0);start()
}
const skip=()=>advance(props.receipt.durationMs,screenTime.value,0,false)
onMounted(()=>{document.addEventListener('visibilitychange',visibilityChanged);reset();showBark()})
watch(()=>props.receipt.seed,()=>{reset();showBark()})
onBeforeUnmount(()=>{stop();document.removeEventListener('visibilitychange',visibilityChanged)})
async function again(){
  if(props.busy||working.value)return
  working.value=true;notice.value=''
  const previousSeed=props.receipt.seed
  try{
    if(!await props.dispatch(props.tower?{type:'tower-battle',floor:props.state.towerFloor+1}:{type:'battle-resolve',chapter:props.receipt.chapter,stage:props.receipt.stage,seed:props.state.campaignRng}))notice.value='Вернитесь к подготовке отряда.'
    else{await nextTick();if(props.receipt.seed===previousSeed)showBark()}
  }finally{working.value=false}
}
const pct=(n:number,d:number)=>Math.min(100,Math.max(0,d?n/d*100:0))
</script>
<template>
<section class="campaign-view battle-view">
  <ScreenBackdrop v-if="tower" art="bg-tower" />
  <ScreenHeader :title="tower?'Башня Разлома':`Бой ${receipt.chapter}-${receipt.stage}`" @back="$emit('back',done)" />
  <div v-if="!done" class="battle-controls"><button v-for="value in ([1,2,4] as const)" :key="value" class="ship-button" :aria-pressed="speed===value" @click="setSpeed(value)">×{{ value }}</button><button class="ship-button" @click="skip">Пропустить</button></div>
  <div class="battle-field">
    <div v-for="(row,index) in rows" :key="index" class="battle-row" :class="{enemy:row.enemy}">
      <article v-for="u in row.units" :key="u.id" class="battle-unit" :class="['rarity-'+heroDefinition(u.heroId)?.rarity,{dead:visuals[u.id]?.hp===0,exiled:!!visuals[u.id]?.statuses.exile}]">
        <div class="battle-face" :class="{'ult-active':!done&&!reduced()&&(visuals[u.id]?.ultUntil??0)>screenTime,paused}"><BattlePortrait :unit="u" :enemy="row.enemy" /><BombTimers :statuses="visuals[u.id]?.statuses" :expires="visuals[u.id]?.statusExpires" :now-ms="time" />
          <button v-if="!row.enemy&&bark?.heroId===u.heroId" class="battle-bark" :data-mood="bark.mood" :aria-label="'Скрыть реплику: '+bark.text" @click="dismissBark">{{ bark.text }}</button>
          <template v-if="!done"><span v-for="amount in visuals[u.id]?.floats" :key="amount.key" class="battle-float" :class="amount.kind" :style="{top:(8+amount.lane*18)+'%'}">{{ (amount.kind==='damage'?'−':'+')+formatInteger(amount.amount) }}</span></template>
          <span v-if="!done&&!reduced()&&(visuals[u.id]?.ultUntil??0)>screenTime" class="ult-flash">Ульта</span>
        </div>
        <small>{{ name(u) }}</small>
        <div class="battle-hp-row"><img v-if="!row.enemy&&receipt.neuroSync>1" class="battle-neurosync" :src="artUrl('training-complete')" :alt="'Нейросинхрон +'+formatDecimal((receipt.neuroSync-1)*100)+'%'">
        <div class="battle-bar hp" role="meter" aria-label="HP" :aria-valuenow="Math.round(visuals[u.id]?.hp??0)" :aria-valuemax="Math.round(visuals[u.id]?.maxHp??1)" aria-valuemin="0"><span :style="{width:pct(visuals[u.id]?.hp??0,visuals[u.id]?.maxHp??1)+'%'}"></span></div></div>
        <div class="battle-bar shield" aria-label="Щит"><span :style="{width:pct(visuals[u.id]?.shield??0,visuals[u.id]?.maxHp??1)+'%'}"></span></div>
        <div class="battle-bar energy" aria-label="Энергия"><span :style="{width:pct(visuals[u.id]?.energy??0,100)+'%'}"></span></div>
        <BattleStatuses :statuses="visuals[u.id]?.statuses" :expires="visuals[u.id]?.statusExpires" :now-ms="time" />
      </article>
    </div>
  </div>
  <section v-if="done" class="ship-placeholder">
    <h3>{{ receipt.winner==='A'?'Победа':'Поражение' }}</h3>
    <p v-if="receipt.winner==='timeout'">Время вышло.</p>
    <p v-if="receipt.firstClear">+{{ formatInteger(receipt.reward.credits) }} кредитов · +{{ formatInteger(receipt.reward.essence) }} эссенции · +{{ formatInteger(receipt.reward.heroXp) }} опыта · +{{ formatInteger(receipt.reward.crystals) }} кристаллов<span v-if="receipt.freeSummons"> · +1 призыв</span></p>
    <p v-else>Наград нет.</p>
    <p v-if="receipt.firstClear&&tower&&state.towerFloor%10===0">+1 билет призыва в Трюм<span v-if="state.towerFloor%50===0&&state.towerFloor<300"> · +1 легендарный ящик в Трюм</span></p>
    <p v-if="receipt.firstClear&&!tower&&receipt.stage===20">+1 капсула времени · 8 часов в Трюм</p>
    <EquipmentRewards v-if="receipt.firstClear" :drops="state.equipment.battleDrops" />
    <button v-if="receipt.firstClear" class="ship-button" @click="$emit('back',done)">Дальше</button>
    <button v-else class="ship-button" :disabled="busy||working" @click="again">Повторить</button>
    <p v-if="notice" role="status">{{ notice }}</p>
  </section>
</section>
</template>

<style scoped>
.battle-unit.exiled .battle-face {opacity:.35}
.battle-float {animation-duration:700ms}
.battle-face.paused .battle-float {animation-play-state:paused}
.battle-face.ult-active {box-shadow:0 0 14px 4px #ffd66c}
.battle-face.ult-active :deep(img) {filter:brightness(1.4)}
.ult-flash {animation:none;top:auto;bottom:0}
@media(prefers-reduced-motion:reduce){
  .battle-face.ult-active {box-shadow:none}
  .battle-face.ult-active :deep(img) {filter:none}
}
</style>
