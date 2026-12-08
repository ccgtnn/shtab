<script setup lang="ts">
import { onMounted,onBeforeUnmount,ref } from 'vue'
import { artUrl } from './ship/layout'
defineProps<{pending:boolean;busy?:boolean}>()
const emit=defineEmits<{update:[];later:[]}>()
const update=ref<globalThis.HTMLButtonElement>()
let previous:HTMLElement|null=null
onMounted(()=>{previous=document.activeElement instanceof HTMLElement?document.activeElement:null;update.value?.focus()})
onBeforeUnmount(()=>previous?.focus())
function trap(event:globalThis.KeyboardEvent){
 if(event.key!=='Tab')return
 event.preventDefault()
 const buttons=(event.currentTarget as HTMLElement).querySelectorAll<globalThis.HTMLButtonElement>('button:not(:disabled)')
 const index=Array.from(buttons).indexOf(document.activeElement as globalThis.HTMLButtonElement)
 buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus()
}
</script>
<template>
 <Teleport to="body">
  <div class="update-backdrop" @keydown.esc="emit('later')" @keydown="trap">
   <section class="update-prompt" role="alertdialog" aria-modal="true" aria-labelledby="update-title" aria-describedby="update-description">
    <img class="update-emblem" :src="artUrl('nav-hq')" alt="" width="96" height="96">
    <h2 id="update-title">Корабль обновлён!</h2>
    <p id="update-description">{{ pending?'Новая версия готова. Непереданные действия останутся на этом устройстве и отправятся позже.':'Новая версия готова. Прогресс сохранён.' }}</p>
    <button ref="update" class="update-primary" type="button" :disabled="busy" @click="emit('update')">Обновить</button>
    <button class="update-later" type="button" :disabled="busy" @click="emit('later')">Позже</button>
   </section>
  </div>
 </Teleport>
</template>
<style scoped>
.update-backdrop {position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:64px 16px max(24px,env(safe-area-inset-bottom));background:#000b;color:#f5eddb}
.update-prompt {position:relative;width:min(300px,100%);max-height:calc(100dvh - 88px - env(safe-area-inset-bottom));overflow:visible;border:1px solid #cfae62;border-radius:22px;background:linear-gradient(#22304a,#141d2c);padding:56px 20px 16px;text-align:center;box-shadow:0 16px 60px #0009}
.update-emblem {position:absolute;top:-48px;left:calc(50% - 48px);object-fit:contain;filter:drop-shadow(0 4px 8px #0009)}
.update-prompt h2 {margin:0;font-size:1.3rem;color:#f2d898}
.update-prompt p {font-size:.95rem;line-height:1.45;margin:14px 0 20px}
.update-prompt button {width:100%;min-height:44px;font:inherit;cursor:pointer;border:0;border-radius:12px}
.update-primary {background:linear-gradient(#f3db9b,#cfae62);color:#211b10;font-weight:700}
.update-later {background:transparent;color:#c9d3e3;margin-top:6px}
.update-prompt button:disabled {opacity:.6;cursor:wait}
</style>
