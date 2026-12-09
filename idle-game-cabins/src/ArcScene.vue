<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import { relationship,sceneFor,sceneSpeech,visibleArcAnswers,type CabinsState,type ArcAction } from './logic'
const props=defineProps<{state:CabinsState;sceneId:string;artUrl:(id:string)=>string;busy:boolean;dispatch:(action:unknown)=>unknown}>()
defineEmits<{close:[]}>()
const room=computed(()=>relationship(props.state,'vale')),scene=computed(()=>sceneFor(props.sceneId)!)
const progress=computed(()=>room.value.arcs[scene.value.arc])
const finished=computed(()=>progress.value?.node===null?progress.value.results[scene.value.scene-1]:undefined)
const speech=computed(()=>finished.value?scene.value.finals[finished.value]:progress.value?sceneSpeech(scene.value,progress.value):scene.value.nodes[0]!)
const answers=computed(()=>progress.value?visibleArcAnswers(room.value,scene.value,progress.value):[])
const reply=computed(()=>progress.value?.node?.includes(':reply:'))
const fallback=ref(false),working=ref(false),error=ref('')
watch(()=>speech.value.mood,()=>{fallback.value=false})
const art=computed(()=>fallback.value||speech.value.mood==='shy'?'hero-vale-home':'hero-vale-mood-'+speech.value.mood)
async function send(action:ArcAction){
 if(props.busy||working.value)return
 working.value=true;error.value=''
 try{if(await props.dispatch(action)===false)error.value='Сейчас это действие недоступно.'}finally{working.value=false}
}
function answer(index:number){if(progress.value?.node)void send({type:'arc-answer',heroId:'vale',sceneId:props.sceneId,node:progress.value.node,answer:index})}
function next(){if(progress.value?.node)void send({type:'arc-next',heroId:'vale',sceneId:props.sceneId,node:progress.value.node})}
</script>
<template>
 <section class="arc-screen" role="dialog" aria-modal="true" :aria-label="scene.title">
  <div class="arc-card"><h2>{{ scene.title }}</h2>
   <div class="mood-frame"><Transition name="mood"><img :key="speech.mood+speech.text" :src="artUrl(art)" alt="Вейл" @error="fallback=true"></Transition></div>
   <p class="arc-speech" aria-live="polite">{{ speech.text }}</p>
   <p v-if="finished" class="arc-result">{{ finished==='warm'?'+4':finished==='even'?'+2':'0' }} доверия</p>
   <button v-else-if="reply" class="arc-button" :disabled="busy||working" @click="next">Дальше</button>
   <template v-else><button v-for="option in answers" :key="option.index" class="arc-button" :disabled="busy||working" @click="answer(option.index)"><span v-if="option.requires">🎧 </span><span :class="{action:option.text.startsWith('(')}">{{ option.text }}</span></button></template>
   <p v-if="error" role="alert">{{ error }}</p>
   <button class="arc-button leave" @click="$emit('close')">{{ finished?'Закрыть':'Уйти · продолжим позже' }}</button>
  </div>
 </section>
</template>
<style scoped>
.arc-screen{position:fixed;inset:var(--cabin-top,0px) 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:16;overflow:auto;background:#0b1220;color:#e6edf7;padding:16px}.arc-card{display:grid;gap:12px;width:100%;max-width:430px;margin:auto;padding-bottom:24px}.arc-card h2,.arc-card p{margin:0;line-height:1.5;overflow-wrap:anywhere}.mood-frame{height:min(43dvh,340px);display:grid;place-items:center;overflow:hidden}.mood-frame img{grid-area:1 / 1;height:100%;width:100%;object-fit:contain;min-height:0}.arc-button{min-height:44px;width:100%;padding:12px;border:1px solid #a58b67;background:#263249;border-radius:12px;color:inherit;font:inherit;text-align:left;cursor:pointer}.arc-button:disabled{opacity:.5}.action{font-style:italic}.arc-result{color:#9fd4fa}.leave{margin-top:8px}.mood-enter-active,.mood-leave-active{transition:opacity 200ms ease}.mood-enter-from,.mood-leave-to{opacity:0}@media(prefers-reduced-motion:reduce){.mood-enter-active,.mood-leave-active{transition:none}}
</style>
