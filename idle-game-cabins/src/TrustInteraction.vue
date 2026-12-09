<script setup lang="ts">
import { computed,onBeforeUnmount,ref,watch } from 'vue'
import { valeHeard,dialogueFor,sparkDuration,relationship,type CabinsState,type CabinEvent,type TrustAction,type CabinHero } from './logic'
import { gifts } from './content/trust'
import { storyFor } from './content/stories'
const props=defineProps<{state:CabinsState;heroes?:readonly CabinHero[];ownedHeroes?:readonly string[];heroId:string;trust:number;artUrl:(id:string)=>string;day:string;busy:boolean;dispatch:(action:unknown)=>unknown;event?:CabinEvent;topic?:number;chapter?:number;peek?:number}>()
const emit=defineEmits<{close:[]}>()
const outcome=ref('')
const registry=computed(()=>storyFor(props.heroId))
const clue=computed(()=>props.peek===undefined?null:props.heroId==='vale'?{lines:[valeHeard[props.peek]!.text],hint:''}:registry.value?.topics[props.peek]?.clue)
const step=ref(0),working=ref(false),result=ref(''),spark=ref(false),ready=ref(false)
const dialogue=computed(()=>props.event?.kind==='dialogue'?dialogueFor(props.event,props.state,props.ownedHeroes??props.heroes?.filter(h=>h.owned).map(h=>h.id)??[]):null)
const story=computed(()=>props.chapter===undefined?null:registry.value?.chapters[props.chapter])
const topic=computed(()=>props.topic===undefined?null:registry.value?.topics[props.topic])
const line=computed(()=>story.value?.lines[step.value]??'')
const heroName=(id:string)=>props.heroes?.find(hero=>hero.id===id)?.name??id
const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
let delay:ReturnType<typeof globalThis.setTimeout>|undefined,ending:ReturnType<typeof globalThis.setTimeout>|undefined
function resetTimers(){globalThis.clearTimeout(delay);globalThis.clearTimeout(ending);spark.value=false}
function flash(duration:number,done:()=>void){
 spark.value=true
 ending=globalThis.setTimeout(()=>{spark.value=false;done()},duration)
}
watch(()=>props.event,()=>{
 resetTimers();step.value=0;ready.value=false
 if(dialogue.value?.special!=='truth')return
 // Truth and lie have identical response timing; there is just one possible flash.
 delay=globalThis.setTimeout(()=>{
  if(dialogue.value?.lie)flash(sparkDuration(props.trust),()=>{ready.value=true})
  else ending=globalThis.setTimeout(()=>{ready.value=true},sparkDuration(props.trust))
 },1000)
},{immediate:true})
watch(line,value=>{if(!story.value)return;resetTimers();if(value.includes('[вспышка]'))flash(700,()=>{})},{immediate:true})
onBeforeUnmount(resetTimers)
async function send(action:TrustAction,message:string,summary=''){
 if(props.busy||working.value)return
 working.value=true
 try{
  if(await props.dispatch(action)===false){result.value='Действие недоступно: событие закончилось или не хватает ресурсов';outcome.value='';return}
  result.value=message;outcome.value=summary
 }finally{working.value=false}
}
function answer(value:string){
 if(!props.event||!dialogue.value)return
 const correct=value===dialogue.value.correct
 void send({type:'dialogue',day:props.event.day,line:props.event.line,heroId:props.heroId,answer:value},correct?dialogue.value.success:dialogue.value.failure)
}
function topicAnswer(value:string){if(topic.value&&props.topic!==undefined)void send({type:'topic',day:props.day,heroId:props.heroId,topic:props.topic,answer:value},value===topic.value.good?topic.value.goodReaction:topic.value.badReaction,value===topic.value.good?'✓ Тема открыта · +2 доверия':'Можно вернуться завтра')}
async function nextChapter(){
 if(!story.value||props.chapter===undefined)return
 if(step.value<story.value.lines.length-1){step.value++;return}
 // Already read chapters remain readable without sending a duplicate command.
 if(!((props.state.data.heroes as Record<string,{chapters:number[]}>|undefined)?.[props.heroId]?.chapters??[]).includes(props.chapter))await send({type:'chapter',heroId:props.heroId,chapter:props.chapter},'')
 emit('close')
}
</script>
<template>
 <section class="trust-overlay" role="dialog" aria-modal="true" :aria-label="clue?'Подслушать':story?registry?.title:dialogue?.title??'Разговор'">
  <div class="interaction-card">
   <button class="close" type="button" aria-label="Закрыть разговор" @click="$emit('close')">×</button>
   <h2>{{ clue?'Подслушать':story?story.title:dialogue?.special?dialogue.title:event?.kind==='gift'?'Подарок':topic?'Общие темы':'Разговор' }}</h2>
   <div v-if="story||dialogue?.special==='truth'" class="interaction-art">
    <img :src="artUrl(story?.art??dialogue?.art??'hero-'+heroId)" :alt="dialogue?.artAlt??heroName(heroId)">
    <i v-if="spark" class="spark" :class="{steady:reduced()}" :style="{'--spark-time':(story?700:sparkDuration(trust))+'ms'}" :aria-label="dialogue?.sparkLabel??(registry?.special?.type==='truth'?registry.special.sparkLabel:'Искра')" />
   </div>
   <template v-if="result"><p role="status">{{ result }}</p><p v-if="outcome" class="topic-outcome">{{ outcome }}</p><button class="trust-button" @click="$emit('close')">Закрыть</button></template>
   <template v-else-if="clue">
    <div class="listening-door" aria-hidden="true"><span>🎧</span></div><h3>За дверью…</h3>
    <p v-for="(text,i) in clue.lines" :key="i" class="overheard">{{ text }}</p><p v-if="clue.hint" class="peek-clue">Подсказка: {{ clue.hint }}</p><button class="trust-button" @click="$emit('close')">Закрыть</button>
   </template>
   <template v-else-if="story">
    <p class="story-line">{{ line.replace('[вспышка]','').trim() }}</p>
    <button class="trust-button" :disabled="busy||working" @click="nextChapter">{{ step===story.lines.length-1?'Закончить':'Дальше' }}</button>
   </template>
   <template v-else-if="event?.kind==='gift'">
    <p>Выбери подарок</p>
    <button v-for="gift in gifts" :key="gift.id" class="trust-button" :disabled="busy||working" @click="send({type:'gift',day:event.day,line:event.line,heroId,gift:gift.id},heroId==='vale'?'Не надо было. ...Положи сюда':'Это мне? Спасибо, капитан')">{{ gift.name }} · {{ gift.label }}</button>
   </template>
   <template v-else-if="topic">
    <template v-if="step===0"><p>{{ topic.question }}</p><button class="trust-button" @click="step=1">Дальше</button></template>
    <template v-else-if="step===1"><p>{{ topic.reply }}</p><button class="trust-button" @click="step=2">Дальше</button></template>
    <template v-else><button v-for="value in [topic.good,topic.bad]" :key="value" class="trust-button" :disabled="busy||working" @click="topicAnswer(value)">{{ value }}<small v-if="value===topic.good&&relationship(state,heroId).clues.includes(props.topic!)" aria-label="Есть подсказка"> 🎧</small></button></template>
   </template>
   <template v-else-if="dialogue">
    <template v-if="!step&&!dialogue.special"><p class="dialogue-story">{{ dialogue.story }}</p><button class="trust-button" @click="step=1">Дальше</button></template>
    <template v-else>
     <div v-if="dialogue.special==='voice'" class="voice-performer"><img :src="artUrl('hero-'+heroId+'-face')" :alt="heroName(heroId)" width="64" height="64"><strong>{{ dialogue.caption }}</strong></div>
     <p v-if="dialogue.special" class="voice-greeting">{{ dialogue.story }}</p><h3>{{ dialogue.question }}</h3>
     <button v-for="value in dialogue.answers" :key="value" class="trust-button" :disabled="busy||working||dialogue.special==='truth'&&!ready" @click="answer(value)"><img v-if="dialogue.special==='voice'" :src="artUrl('hero-'+value+'-face')" alt="" width="36" height="36"><span>{{ dialogue.special==='voice'?heroName(value):value }}</span></button>
    </template>
   </template>
  </div>
 </section>
</template>
<style scoped>
.listening-door{height:210px;width:140px;max-width:100%;margin:auto;border:8px solid #1e2632;background:linear-gradient(90deg,#080b10,#161d28);box-shadow:0 0 30px #000;display:flex;align-items:center;justify-content:flex-end;padding:14px}.listening-door span{font-size:28px}.overheard{font-style:italic}
.peek-art{width:100%;max-height:45dvh;object-fit:contain;border-radius:14px}.peek-clue,.topic-outcome{padding:12px;background:#24334a;border-radius:12px}
.trust-overlay{position:fixed;inset:var(--cabin-top,0px) 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:14;overflow:auto;background:#0b1220;padding:16px;color:#e6edf7}
.interaction-card{position:relative;max-width:430px;margin:auto;display:grid;gap:12px;padding-bottom:16px}.interaction-card h2{font-size:20px;margin:8px 44px 0 0}.interaction-card h3,.interaction-card p{margin:0;line-height:1.5}
.interaction-art{position:relative;aspect-ratio:2/3;width:min(100%,34.66dvh);margin:auto;overflow:hidden;border-radius:16px}.interaction-art img{width:100%;height:100%;object-fit:contain}.spark{position:absolute;left:54%;top:72%;width:15px;height:15px;border-radius:50%;background:#eed5ff;box-shadow:0 0 18px 12px #b260ee;transform:translate(-50%,-50%);animation:glow var(--spark-time) ease-in-out 1}.spark.steady{animation:none;opacity:.8}
.close{position:absolute;right:0;top:0;min-width:44px;min-height:44px;background:#202d40;border:1px solid #7a88a5;color:inherit;border-radius:50%;font:inherit;font-size:24px}
.voice-performer{display:flex;align-items:center;gap:12px;padding:16px 0}.voice-performer img{border-radius:50%;object-fit:cover;border:1px solid #a7b8df}.voice-greeting{padding:14px;background:#1d2940;border-left:3px solid #a5a0e8;border-radius:8px}.trust-button img{border-radius:50%;object-fit:cover}.trust-button{display:flex;align-items:center;justify-content:center;gap:10px;min-height:44px;width:100%;padding:10px 12px;border:1px solid #a58b67;border-radius:12px;background:#263249;color:inherit;font:inherit;cursor:pointer}.trust-button:disabled{opacity:.5;cursor:default}
@keyframes glow{0%,100%{opacity:.25}50%{opacity:1}}
@media(prefers-reduced-motion:reduce){.spark{animation:none;opacity:.8}}
</style>
