<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref,useId } from 'vue'
defineEmits<{sync:[]}>()
const props=defineProps<{offline:boolean;pending:number;busy:boolean;blocked:boolean;notice?:string}>()
const opened=ref(false),root=ref<HTMLElement|null>(null),tooltipId=useId()
// Preserve the priority of the former home status line, including pending before busy.
const state=computed(()=>props.offline?'offline':props.pending?'pending':props.busy?'busy':props.blocked?'blocked':'saved')
const label=computed(()=>({offline:'Нет сети',pending:'Ожидает отправки ('+props.pending+')',busy:'Синхронизация…',blocked:'Сохранение остановлено',saved:'Синхронизировано'})[state.value])
const explanation=computed(()=>label.value+(props.blocked&&props.notice?' · '+props.notice:''))
function outside(event:globalThis.PointerEvent){if(event.target instanceof globalThis.Node&&!root.value?.contains(event.target))opened.value=false}
onMounted(()=>document.addEventListener('pointerdown',outside,true))
onBeforeUnmount(()=>document.removeEventListener('pointerdown',outside,true))
</script>
<template>
 <div ref="root" class="sync-status" @keydown.esc="opened=false">
  <button type="button" class="sync-button" :class="state" :aria-label="label" :aria-expanded="opened" :aria-controls="tooltipId" @click="opened=!opened;$emit('sync')">
   <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 21a5 5 0 0 1-1-9.9A8 8 0 0 1 20.4 9 6 6 0 0 1 20 21Z" />
    <path v-if="state==='saved'" d="m9 14 3 3 5-6" />
    <path v-else-if="state==='offline'" d="m3 3 20 20" />
    <g v-else-if="state==='busy'" class="sync-arrows"><path d="M9 14a4 4 0 0 1 7-2m0-3v3h-3M17 16a4 4 0 0 1-7 2m0 3v-3h3" /></g>
    <path v-else-if="state==='blocked'" d="M13 11v5m0 3h.01" />
   </svg>
   <span v-if="state==='pending'" class="sync-pending">{{ pending }}</span>
  </button>
  <span class="sync-announcement" role="status">{{ label }}</span>
  <p v-if="opened" :id="tooltipId" class="sync-explanation">{{ explanation }}</p>
 </div>
</template>
<style scoped>
.sync-status {position:relative;flex:none;width:44px;height:44px}
.sync-button {position:relative;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;background:transparent;cursor:pointer}
.saved {color:#77d6ad}.busy {color:#93c9fa}.pending {color:#edc96f}.offline,.blocked {color:#ee7a86}
.sync-pending {position:absolute;right:0;bottom:0;font-size:10px;font-weight:700;line-height:14px;background:var(--ship-bg);border-radius:8px;padding:0 3px}
.sync-explanation {position:absolute;right:0;top:100%;z-index:60;width:max-content;max-width:min(280px,calc(100vw - 32px));margin:4px 0 0;padding:10px;border:1px solid #72849c;border-radius:10px;background:#142235;color:var(--ship-text);font-size:12px;box-shadow:0 4px 12px #0008}
.sync-announcement {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.sync-arrows {transform-origin:13px 15px;animation:sync-spin 1.4s linear infinite}
@keyframes sync-spin {to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.sync-arrows {animation:none}}
</style>
