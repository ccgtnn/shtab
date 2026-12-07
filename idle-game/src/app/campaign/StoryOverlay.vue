<script setup lang="ts">
import { onBeforeUnmount,onMounted,ref } from 'vue'
import type { StoryScene } from '../../meta'
import { artUrl } from '../ship/layout'

const props=defineProps<{scene:StoryScene;intro?:boolean;review?:boolean}>()
const emit=defineEmits<{done:[]}>()
const loading=ref(true),ready=ref(false),visible=ref(false),line=ref('')
const letters=Array.from(props.scene.text)
let index=0,finished=false
let timeout:ReturnType<typeof globalThis.setTimeout>|undefined
let typeTimer:ReturnType<typeof globalThis.setInterval>|undefined
function full(){
  globalThis.clearInterval(typeTimer)
  line.value=props.scene.text
}
function reveal(hasArt:boolean){
  if(ready.value||finished)return
  globalThis.clearTimeout(timeout)
  ready.value=true
  loading.value=false
  visible.value=hasArt
  if(!hasArt||!props.intro||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){full();return}
  typeTimer=globalThis.setInterval(()=>{
    line.value+=letters[index++]??''
    if(index>=letters.length)full()
  },28)
}
function done(){
  if(finished)return
  finished=true
  emit('done')
}
function tap(){
  if(!ready.value){reveal(false);full();return}
  if(line.value!==props.scene.text){full();return}
  done()
}
onMounted(()=>{
  timeout=globalThis.setTimeout(()=>reveal(false),3000)
})
onBeforeUnmount(()=>{globalThis.clearTimeout(timeout);globalThis.clearInterval(typeTimer)})
</script>

<template>
  <Teleport to="body">
  <section class="story-overlay" role="dialog" aria-modal="true" :aria-label="scene.title" :class="{'story-boss':scene.kind==='boss'}" @click.self="intro&&tap()">
    <img v-if="loading||visible" class="story-art" :class="{visible}" :src="artUrl(scene.art)" alt="" @load="reveal(true)" @error="reveal(false)">
    <div v-if="intro" class="story-tap" @click="tap">
      <div class="story-copy">
        <h2>{{ scene.title }}</h2>
        <p :class="{description:scene.description}">{{ line }}</p>
        <button class="ship-button story-next" @click.stop="tap">{{ ready&&line===scene.text?'В бой':'Показать фразу' }}</button>
      </div>
    </div>
    <div v-else class="story-copy">
      <h2>{{ scene.title }}</h2>
      <p :class="{description:scene.description}">{{ scene.text }}</p>
      <button class="ship-button story-next" @click="done">{{ review?'Назад':'Далее' }}</button>
    </div>
    <button v-if="intro" class="ship-button story-skip" @click.stop="done">Пропустить</button>
  </section>
  </Teleport>
</template>

<style scoped>
.story-overlay {position:fixed;inset:0;z-index:90;background:#0b111b;color:#f2f4ff;display:grid;align-items:end;overflow:auto;isolation:isolate}
.story-art {position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;opacity:0;pointer-events:none}
.story-art.visible {opacity:1;animation:story-appear 380ms ease-out both}
.story-overlay::before {content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(transparent 36%,#080d18ef 83%);pointer-events:none}
.story-tap {width:100%;min-height:100%;display:grid;align-items:end}
.story-copy {width:min(100%,560px);margin-inline:auto;padding:16px max(env(safe-area-inset-right),16px) max(env(safe-area-inset-bottom),16px) max(env(safe-area-inset-left),16px)}
.story-copy h2 {font-size:clamp(1.5rem,6vw,2.4rem);margin:0 0 10px;text-shadow:0 2px 8px #000}
.story-copy p {line-height:1.45;min-height:4.5em;text-shadow:0 2px 6px #000}
.description {font-style:italic}
.story-skip {position:absolute;top:max(env(safe-area-inset-top),12px);right:max(env(safe-area-inset-right),12px)}
@keyframes story-appear {from {opacity:0;transform:scale(1.035)} to {opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.story-art.visible{animation:none}}
</style>
