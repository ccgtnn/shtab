<script setup lang="ts">
import { ref,onMounted,onBeforeUnmount } from 'vue'
const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const reduced=ref(media?.matches??false)
const update=()=>{reduced.value=media?.matches??false}
onMounted(()=>media?.addEventListener('change',update))
onBeforeUnmount(()=>media?.removeEventListener('change',update))
</script>
<template><div v-if="!reduced" class="season-snow" aria-hidden="true"><i v-for="n in 16" :key="n" :style="{left:((n*37)%100)+'%',animationDelay:-(n%9)+'s',animationDuration:(9+n%5)+'s'}" /></div></template>
<style scoped>
.season-snow {position:fixed;inset:0;z-index:5;overflow:hidden;pointer-events:none}
.season-snow i {position:absolute;top:-8px;width:4px;height:4px;border-radius:50%;background:#e5f5ff;opacity:.65;animation:season-snowfall linear infinite;will-change:transform}
@keyframes season-snowfall {from{transform:translate3d(0,-10px,0)}to{transform:translate3d(24px,105vh,0)}}
@media(prefers-reduced-motion:reduce){.season-snow {display:none}.season-snow i {animation:none}}
</style>
