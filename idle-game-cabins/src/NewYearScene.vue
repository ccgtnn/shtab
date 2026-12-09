<script setup lang="ts">
import { ref } from 'vue'
import { newYearScene } from './logic'
import ScreenHeader from './ScreenHeader.vue'
const props=defineProps<{heroId:string;name:string;day:string;artUrl:(id:string)=>string;busy:boolean;dispatch:(action:unknown)=>unknown}>()
const emit=defineEmits<{close:[]}>()
const fallback=ref(false),working=ref(false),notice=ref('')
async function finish(){
 if(props.busy||working.value)return
 working.value=true
 try{if(await props.dispatch({type:'ny-scene',day:props.day,heroId:props.heroId})===false)notice.value='Сценка сейчас недоступна';else emit('close')}finally{working.value=false}
}
</script>
<template>
 <section class="ny-scene" role="dialog" aria-modal="true" :aria-label="'Новый год · '+name">
  <div class="ny-story">
   <ScreenHeader :title="'Новый год · '+name" @back="$emit('close')" />
   <img :src="artUrl('hero-'+heroId+(fallback?'-home':'-newyear'))" :alt="name" @error="fallback=true">
   <p v-for="line in newYearScene(heroId)" :key="line">{{ line }}</p>
   <button class="trust-button" :disabled="busy||working" @click="finish">Завершить · +5 доверия</button>
   <p v-if="notice" role="status">{{ notice }}</p>
  </div>
 </section>
</template>
<style scoped>
.ny-scene{position:fixed;inset:0 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:10;overflow:auto;background:#111b2a;padding:16px;padding-top:max(16px,env(safe-area-inset-top));color:#edf2f8}.ny-story{max-width:430px;margin:auto;display:grid;gap:14px}.ny-story img{width:100%;max-height:55dvh;object-fit:contain}.ny-story p{margin:0;line-height:1.6}.ny-story button{min-height:44px;padding:12px;border:1px solid #c6ac6b;border-radius:12px;background:#24334b;color:#edf2f8;font:inherit}
</style>
