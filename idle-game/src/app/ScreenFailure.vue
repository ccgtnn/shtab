<script setup lang="ts">
import { computed,inject,onBeforeUnmount,onMounted,ref } from 'vue'
import { screenRecoveryKey } from './screen-recovery'
import { artUrl } from './ship/layout'
// Async-component exceptions must not become DOM attributes.
defineOptions({inheritAttrs:false})
const props=defineProps<{renderError?:boolean}>()
const recovery=inject(screenRecoveryKey)
const online=ref(globalThis.navigator.onLine),busy=ref(false)
const connection=()=>{online.value=globalThis.navigator.onLine}
onMounted(()=>{globalThis.addEventListener('online',connection);globalThis.addEventListener('offline',connection)})
onBeforeUnmount(()=>{globalThis.removeEventListener('online',connection);globalThis.removeEventListener('offline',connection)})
const title=computed(()=>props.renderError?'Что-то сломалось':online.value?'Вышла новая версия?':'Нет связи')
const text=computed(()=>props.renderError?'Вернись на главную или обнови игру. Прогресс сохранён':online.value?'Не удалось открыть экран. Обнови игру, прогресс сохранён':'Экран откроется, когда появится интернет. Прогресс сохранён')
async function refresh(){if(busy.value)return;busy.value=true;await recovery?.refresh()}
</script>
<template>
 <div class="screen-failure">
  <section class="screen-failure-card" role="alert" aria-label="Ошибка экрана">
   <img :src="artUrl('nav-hq')" alt="" width="96" height="96">
   <h2>{{ title }}</h2><p>{{ text }}</p>
   <button class="failure-refresh" type="button" :disabled="busy" @click="refresh">Обновить</button>
   <button class="failure-home" type="button" @click="recovery?.home()">На главную</button>
  </section>
 </div>
</template>
<style scoped>
.screen-failure {position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:64px 16px max(24px,env(safe-area-inset-bottom));background:#000b;color:#f5eddb;box-sizing:border-box}
.screen-failure-card {box-sizing:border-box;position:relative;width:min(300px,100%);max-height:calc(100dvh - 88px - env(safe-area-inset-bottom));overflow:auto;border:1px solid #cfae62;border-radius:22px;background:linear-gradient(#22304a,#141d2c);padding:20px;text-align:center;box-shadow:0 16px 60px #0009}
.screen-failure-card img {object-fit:contain;filter:drop-shadow(0 4px 8px #0009)}
.screen-failure-card h2 {margin:0;font-size:1.3rem;color:#f2d898}
.screen-failure-card p {font-size:.95rem;line-height:1.45;margin:14px 0 20px}
.screen-failure-card button {width:100%;min-height:44px;font:inherit;cursor:pointer;border:0;border-radius:12px}
.failure-refresh {background:linear-gradient(#f3db9b,#cfae62);color:#211b10;font-weight:700}
.failure-home {background:transparent;color:#c9d3e3;margin-top:6px}
.screen-failure-card button:disabled {opacity:.6;cursor:wait}
</style>
