<script setup lang="ts">
import { computed } from 'vue'
import type { SaveState } from '../../meta'
import { giftEntries,giftContents,groupGifts } from './gifts'
import GiftContents from './GiftContents.vue'
const props=defineProps<{state:SaveState;busy:boolean;notice?:string}>()
defineEmits<{close:[];open:[id:string];all:[]}>()
const entries=computed(()=>giftEntries(props.state)),groups=computed(()=>groupGifts(entries.value))
const total=computed(()=>giftContents(entries.value)),count=computed(()=>entries.value.reduce((sum,item)=>sum+item.count,0))
</script>
<template>
 <div class="gift-overlay" @click.self="!busy&&$emit('close')" @keydown.esc="!busy&&$emit('close')">
  <section class="gift-dialog" role="dialog" aria-modal="true" aria-label="Подарки">
   <header><h3>Подарки ×{{ count }}</h3><button class="gift-close" :disabled="busy" aria-label="Закрыть подарки" @click="$emit('close')">×</button></header>
   <section class="gift-total" aria-label="Всего внутри"><h4>Всего внутри</h4><GiftContents :contents="total" /></section>
   <div class="gift-list">
    <article v-for="group in groups" :key="group.key" class="gift-group">
     <div><h4>×{{ group.count }} <small>В каждом</small></h4><GiftContents v-if="group.available" :contents="group.contents" /><p v-else>Содержимое недоступно.</p></div>
     <button class="ship-button" :disabled="busy||!group.available" @click="$emit('open',group.ids[0]!)">Открыть</button>
    </article>
   </div>
   <p v-if="notice" class="gift-notice" role="status">{{ notice }}</p>
   <footer v-if="count>1"><button class="ship-button gift-open-all" :disabled="busy" @click="$emit('all')">Открыть все</button></footer>
  </section>
 </div>
</template>
<style scoped>
.gift-overlay {position:fixed;inset:0;z-index:50;background:#000b;display:grid;place-items:center;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
.gift-dialog {display:flex;flex-direction:column;gap:10px;width:min(100%,400px);max-height:calc(100dvh - max(16px,env(safe-area-inset-top)) - max(16px,env(safe-area-inset-bottom)));min-height:0;padding:14px;background:var(--ship-bg);border:1px solid #b1965c;border-radius:16px;box-shadow:0 8px 30px #0008}
.gift-dialog header {display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}
.gift-dialog h3,.gift-dialog h4,.gift-dialog p {margin:0}
.gift-dialog h3 {font-size:17px}.gift-dialog h4 {font-size:13px;margin-bottom:7px}.gift-dialog small {font-size:10px;color:#a9bbce;font-weight:400}
.gift-close {width:36px;height:36px;flex:none;border:0;border-radius:50%;background:var(--ship-card);color:var(--ship-text);font-size:24px;cursor:pointer}
.gift-total {max-height:26dvh;overflow:auto;flex:none;padding:10px;background:#223149;border-radius:10px}
.gift-list {overflow:auto;min-height:0;overscroll-behavior:contain}
.gift-group {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:12px 0;border-bottom:1px solid #8aa2bb33}
.gift-group .ship-button {min-width:64px;padding:0 8px;font-size:12px}
.gift-dialog footer,.gift-notice {flex:none}.gift-notice {font-size:12px;color:#edc96f}
.gift-open-all {width:100%;background:linear-gradient(#f4d991,#bf8f3c);color:#241b0d;font-weight:700}
</style>
