<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,onBeforeUnmount,onMounted,ref,watch } from 'vue'
import { heroDefinition,replayCampaignBattle,type SaveState,type Command } from '../../meta'
import type { CampaignBattleReceipt,CampaignUnit,BattleEvent } from '../../core'
import { artUrl } from '../ship/layout'
import '../training/neurosync.css'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
import BattlePortrait from './BattlePortrait.vue'
import './campaign.css'
const props=defineProps<{tower?:boolean;receipt:CampaignBattleReceipt;state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
defineEmits<{back:[boolean]}>()
interface VisualUnit {hp:number;maxHp:number;shield:number;energy:number;statuses:Record<string,number>;flash:string;float:string;floatKey:number}
const time=ref(0),speed=ref(1),done=ref(false),working=ref(false),notice=ref('')
const visuals=ref<Record<string,VisualUnit>>({})
let events:BattleEvent[]=[],cursor=0,timer:ReturnType<typeof globalThis.setInterval>|undefined
const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
const all=computed(()=>[...props.receipt.teamA,...props.receipt.teamB])
const name=(u:CampaignUnit)=>u.bossName||heroDefinition(u.heroId)?.name||u.heroId
const rows=computed(()=>[
  {enemy:true,units:props.receipt.teamB.filter(u=>u.position==='back')},
  {enemy:true,units:props.receipt.teamB.filter(u=>u.position==='front')},
  {enemy:false,units:props.receipt.teamA.filter(u=>u.position==='front')},
  {enemy:false,units:props.receipt.teamA.filter(u=>u.position==='back')},
])
const stop=()=>{if(timer!==undefined)globalThis.clearInterval(timer);timer=undefined}
function apply(event:BattleEvent){
  const v=event.targetId?visuals.value[event.targetId]:undefined
  if(v){
    if(event.hp!==undefined)v.hp=event.hp
    if(event.maxHp!==undefined)v.maxHp=event.maxHp
    if(event.shield!==undefined)v.shield=event.shield
    if(event.energy!==undefined)v.energy=event.energy
    if(event.type==='status-add'&&event.status)v.statuses[event.status]=event.stacks??1
    if(event.type==='status-remove'&&event.status)delete v.statuses[event.status]
    if(!reduced()&&(event.type==='damage'||event.type==='heal')&&(event.amount??0)>0){v.float=(event.type==='damage'?'−':'+')+formatInteger(event.amount!);v.floatKey++;v.flash=event.type}
  }
  if(event.type==='ult'&&event.sourceId&&visuals.value[event.sourceId]){const actor=visuals.value[event.sourceId]!;actor.flash='ult';actor.floatKey++}
}
function advance(target:number){
  time.value=Math.min(props.receipt.durationMs,target)
  while(cursor<events.length&&events[cursor]!.tMs<=time.value)apply(events[cursor++]!)
  if(time.value>=props.receipt.durationMs){done.value=true;stop()}
}
function reset(){
  stop();cursor=0;time.value=0;done.value=false
  visuals.value=Object.fromEntries(all.value.map(u=>[u.id,{hp:u.stats.hp,maxHp:u.stats.hp,shield:0,energy:0,statuses:{},flash:'',float:'',floatKey:0}]))
  const result=replayCampaignBattle(props.receipt)
  if(result.winner!==props.receipt.winner||result.durationMs!==props.receipt.durationMs){events=[];done.value=true;notice.value='Доступен сохранённый итог боя.';return}
  events=result.events;advance(0)
  if(!done.value)timer=globalThis.setInterval(()=>advance(time.value+100*speed.value),100)
}
const skip=()=>advance(props.receipt.durationMs)
onMounted(reset);watch(()=>props.receipt.seed,reset);onBeforeUnmount(stop)
async function again(){
  if(props.busy||working.value)return
  working.value=true;notice.value=''
  try{
    if(!await props.dispatch(props.tower?{type:'tower-battle',floor:props.state.towerFloor+1}:{type:'battle-resolve',chapter:props.receipt.chapter,stage:props.receipt.stage,seed:props.state.campaignRng}))notice.value='Вернитесь к подготовке отряда.'
  }finally{working.value=false}
}
const pct=(n:number,d:number)=>Math.min(100,Math.max(0,d?n/d*100:0))
</script>
<template>
<section class="campaign-view battle-view">
  <ScreenBackdrop v-if="tower" art="bg-tower" />
  <ScreenHeader :title="tower?'Башня Разлома':`Бой ${receipt.chapter}-${receipt.stage}`" @back="$emit('back',done)" />
  <p>{{ formatDecimal((time/1000)) }} / 90 с</p>
  <div v-if="!done" class="battle-controls"><button class="ship-button" :aria-pressed="speed===1" @click="speed=1">×1</button><button class="ship-button" :aria-pressed="speed===2" @click="speed=2">×2</button><button class="ship-button" @click="skip">Пропустить</button></div>
  <div class="battle-field">
    <div v-for="(row,index) in rows" :key="index" class="battle-row" :class="{enemy:row.enemy}">
      <article v-for="u in row.units" :key="u.id" class="battle-unit" :class="['rarity-'+heroDefinition(u.heroId)?.rarity,{dead:visuals[u.id]?.hp===0}]">
        <div class="battle-face"><BattlePortrait :unit="u" :enemy="row.enemy" />
          <span v-if="visuals[u.id]?.float&&!done" :key="visuals[u.id]?.floatKey" class="battle-float" :class="visuals[u.id]?.flash">{{ visuals[u.id]?.float }}</span>
          <span v-if="visuals[u.id]?.flash==='ult'&&!done" :key="'ult-'+visuals[u.id]?.floatKey" class="ult-flash">УЛЬТА</span>
        </div>
        <small>{{ name(u) }}</small>
        <div class="battle-hp-row"><img v-if="!row.enemy&&receipt.neuroSync>1" class="battle-neurosync" :src="artUrl('training-complete')" :alt="'Нейросинхрон +'+formatDecimal((receipt.neuroSync-1)*100)+'%'">
        <div class="battle-bar hp" role="meter" aria-label="HP" :aria-valuenow="Math.round(visuals[u.id]?.hp??0)" :aria-valuemax="Math.round(visuals[u.id]?.maxHp??1)" aria-valuemin="0"><span :style="{width:pct(visuals[u.id]?.hp??0,visuals[u.id]?.maxHp??1)+'%'}"></span></div></div>
        <div class="battle-bar shield" aria-label="Щит"><span :style="{width:pct(visuals[u.id]?.shield??0,visuals[u.id]?.maxHp??1)+'%'}"></span></div>
        <div class="battle-bar energy" aria-label="Энергия"><span :style="{width:pct(visuals[u.id]?.energy??0,100)+'%'}"></span></div>
        <div class="battle-statuses"><span v-for="(stacks,key) in visuals[u.id]?.statuses" :key="key" :title="String(key)">{{ key==='poison'?'☠':key==='stun'?'✦':key==='blind'?'◉':'◆' }}<sup v-if="stacks>1">{{ stacks }}</sup></span></div>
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
