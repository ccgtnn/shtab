<script setup lang="ts">
import { computed,onBeforeUnmount,ref,shallowRef,watch } from 'vue'
import { navigatorEngine,navigatorAttempt,FLASH_MS,PAUSE_MS,IDLE_MS,ATTEMPTS,type NavigatorRound,type NavigatorEvent,type NavigatorStats,type BrainResult } from './logic'
const props=defineProps<{start:()=>NavigatorRound|null;rank:number;difficulty:number;busy:boolean;saveError:boolean;interrupted:boolean;afterRank:number;afterDifficulty:number}>()
const emit=defineEmits<{back:[];complete:[round:NavigatorRound,result:BrainResult<NavigatorStats>,durationMs:number]}>()
const phase=ref<'rules'|'prepare'|'preview'|'input'|'feedback'|'result'|'interrupted'>('rules')
const round=shallowRef<NavigatorRound|null>(null),result=shallowRef<BrainResult<NavigatorStats>|null>(null)
const index=ref(0),length=ref(3),flash=ref<{beacon:number;false:boolean}|null>(null),route=ref<number[]>([]),tapColor=ref<'good'|'bad'>('good'),confirmExit=ref(false)
let events:NavigatorEvent[]=[],origin=0,generation=0,inputAt=0,lastInputAt=0
const timers=new Map<string,ReturnType<typeof globalThis.setTimeout>>()
const plan=computed(()=>round.value?navigatorAttempt(round.value,index.value,length.value):null)
const active=computed(()=>['prepare','preview','input','feedback'].includes(phase.value))
const paths=computed(()=>route.value.slice(1).map((id,i)=>{const a=round.value!.beacons[route.value[i]!]!,b=round.value!.beacons[id]!;return {left:a.x*100,top:a.y*100,width:Math.hypot(b.x-a.x,b.y-a.y)*100,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI}}))
const now=()=>Math.max(0,Math.round(globalThis.performance.now()-origin))
function clear(slot:string){globalThis.clearTimeout(timers.get(slot));timers.delete(slot)}
function stop(){for(const slot of timers.keys())clear(slot);generation++;flash.value=null}
function later(slot:string,fn:()=>void,ms:number){clear(slot);const token=generation;timers.set(slot,globalThis.setTimeout(()=>{timers.delete(slot);if(token===generation)fn()},ms))}
function begin(){
 const generated=props.start();if(!generated)return
 stop();round.value=generated;events=[];result.value=null;origin=globalThis.performance.now();index.value=0;length.value=generated.startLength;route.value=[];phase.value='prepare'
}
function present(){
 if(!round.value||!plan.value||phase.value!=='prepare')return
 phase.value='preview';route.value=[];const startedAt=now();inputAt=startedAt+plan.value.inputDelay;events.push({type:'start',attempt:index.value,atMs:startedAt})
 const flashes=plan.value.flashes
 function show(i:number){
  if(i===flashes.length){phase.value='input';lastInputAt=Math.max(now(),inputAt);events.push({type:'ready',attempt:index.value,atMs:lastInputAt});armIdle();return}
  flash.value=flashes[i]!
  later('hide',()=>{flash.value=null;later('step',()=>show(i+1),PAUSE_MS)},FLASH_MS)
 }
 show(0)
}
function armIdle(){later('idle',()=>{events.push({type:'timeout',attempt:index.value,atMs:Math.max(now(),lastInputAt+IDLE_MS)});evaluate()},IDLE_MS)}
function evaluate(){
 if(!round.value)return
 result.value=navigatorEngine.result(round.value,events)
 if(result.value.stats.attempts.length>index.value){clear('idle');phase.value='feedback'}
}
function tap(beacon:number){
 if(phase.value!=='input'||!round.value||!plan.value)return
 const expected=plan.value.expected[route.value.length]
 tapColor.value=beacon===expected?'good':'bad';route.value=[...route.value,beacon]
 lastInputAt=Math.max(now(),lastInputAt);events.push({type:'tap',attempt:index.value,beacon,atMs:lastInputAt});flash.value={beacon,false:false}
 later('tap',()=>{flash.value=null},FLASH_MS)
 evaluate();if(phase.value==='input')armIdle()
}
function advance(){
 if(!round.value||!result.value||phase.value!=='feedback')return
 stop()
 if(index.value+1===ATTEMPTS){phase.value='result';emit('complete',round.value,result.value,now());return}
 index.value++;length.value=result.value.stats.nextLength;route.value=[];phase.value='prepare'
}
function back(){if(active.value)confirmExit.value=true;else emit('back')}
watch(()=>props.interrupted,value=>{if(value){stop();phase.value='interrupted'}})
onBeforeUnmount(stop)
</script>
<template>
 <section class="navigator" aria-label="Навигатор">
  <header><button aria-label="Назад" :disabled="busy" @click="back">←</button><h2>Навигатор</h2><span>Ранг {{ rank }}</span></header>
  <slot name="header-extra" />
  <section v-if="phase==='rules'" class="navigator-card">
   <h3>Запомни маршрут корабля</h3><p>Смотри, какие маяки вспыхивают, затем повтори их порядок. Красную вспышку пропускай. Значок ↺ означает обратный порядок.</p>
   <p>Шесть попыток. После верного маршрута длина растёт, после ошибки уменьшается. Частично верный маршрут тоже учитывается. Во время ввода 20 секунд без тапа завершают попытку.</p>
   <p>Ранг {{ rank }} · сложность {{ difficulty }}</p><button :disabled="busy" @click="begin">Начать</button>
  </section>
  <template v-else-if="active&&round&&plan">
   <p class="navigator-instruction">Попытка {{ index+1 }}/{{ ATTEMPTS }} · {{ length }} маяков</p>
   <p v-if="plan.reverse" class="navigator-direction">↺ В обратном порядке</p><p v-else class="navigator-direction">В прямом порядке</p>
   <p v-if="phase==='preview'" role="status">Запоминай маршрут</p><p v-else-if="phase==='input'" role="status">Повтори маршрут</p>
   <div class="navigator-map">
    <i v-for="(line,i) in paths" :key="i" class="navigator-line" :style="{left:line.left+'%',top:line.top+'%',width:line.width+'%',transform:'rotate('+line.angle+'deg)'}" aria-hidden="true" />
    <button v-for="(beacon,id) in round.beacons" :key="id" class="navigator-beacon" :class="{flashing:flash?.beacon===id,decoy:flash?.beacon===id&&flash.false,good:phase!=='preview'&&flash?.beacon===id&&tapColor==='good',bad:phase!=='preview'&&flash?.beacon===id&&tapColor==='bad'}" :style="{left:beacon.x*100+'%',top:beacon.y*100+'%'}" :disabled="phase!=='input'" :aria-label="'Маяк '+(id+1)" @click="tap(id)"><span aria-hidden="true">✦</span></button>
   </div>
   <button v-if="phase==='prepare'" @click="present">Смотреть маршрут</button>
   <section v-if="phase==='feedback'&&result" class="navigator-card" role="status"><p>{{ result.stats.attempts[index]!.correct }}/{{ result.stats.attempts[index]!.length }}</p><p v-if="result.stats.attempts[index]!.timedOut">20 секунд без ввода</p><button @click="advance">{{ index+1===ATTEMPTS?'Результат':'Следующая попытка' }}</button></section>
  </template>
  <section v-else-if="phase==='result'&&result" class="navigator-card">
   <h3>Лучший маршрут: {{ result.stats.bestRoute }} маяков</h3><p>q {{ Math.round(result.q*100) }}%</p><p v-if="!result.passedAntiAfk">Не пройдена проверка участия.</p>
   <p>Ранг {{ round?.rank }} → {{ afterRank }} · сложность {{ round?.difficulty }} → {{ afterDifficulty }}</p><p v-if="saveError" role="alert">Не удалось сохранить раунд.</p><button :disabled="busy" @click="phase='rules'">Ещё раз</button>
  </section>
  <section v-else-if="phase==='interrupted'" class="navigator-card"><p>Раунд прерван. Вернись, когда сможешь продолжить.</p><button @click="phase='rules'">К правилам</button></section>
  <section v-if="confirmExit" class="navigator-confirm" role="alertdialog" aria-label="Подтвердить выход"><p>Выйти из раунда?</p><button @click="stop();$emit('back')">Выйти</button><button @click="confirmExit=false">Продолжить</button></section>
 </section>
</template>
<style scoped>
.navigator{display:grid;gap:12px;min-width:0;max-width:430px;margin:auto;color:#e9f1ff}.navigator header{display:flex;align-items:center;gap:12px}.navigator header h2{margin:0;flex:1}.navigator button{min-width:44px;min-height:44px;padding:10px 12px;border:1px solid #82b8de;border-radius:12px;background:#20384f;color:inherit;font:inherit;cursor:pointer}.navigator button:disabled{cursor:default}.navigator-card{display:grid;gap:12px;padding:16px;background:#142235;border-radius:16px}.navigator-card p,.navigator-instruction,.navigator-direction{margin:0;line-height:1.5}.navigator-direction{min-height:24px;color:#f4d799}.navigator-map{position:relative;width:100%;aspect-ratio:1;background:radial-gradient(ellipse at 25% 25%,#243e65,transparent 60%),radial-gradient(ellipse at 80% 75%,#312846,transparent 60%),#080f20;border:1px solid #42618a;border-radius:16px;overflow:hidden;box-sizing:border-box}.navigator .navigator-beacon{position:absolute;transform:translate(-50%,-50%);width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:#92b8d3;font-size:27px}.navigator-beacon.flashing{background:#edda77;color:#152b49;box-shadow:0 0 16px #ffe8a0}.navigator-beacon.decoy,.navigator-beacon.bad{background:#a5233c;color:#fff}.navigator-beacon.good{background:#31845c;color:#fff}.navigator-line{position:absolute;height:2px;background:#8ed6e5;transform-origin:left center;pointer-events:none}.navigator-confirm{position:fixed;z-index:20;inset:20% 16px auto;padding:20px;border-radius:16px;background:#15253a;display:grid;gap:12px;box-shadow:0 0 0 100vmax #0009}
</style>
