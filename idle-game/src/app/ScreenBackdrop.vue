<script setup lang="ts">
import { ref,watch } from 'vue'
import { artUrl } from './ship/layout'
const props=defineProps<{art:'bg-tower'|'bg-new-year'|'bg-cargo'|'bg-safe'}>()
const loaded=ref(false)
watch(()=>props.art,()=>{loaded.value=false})
</script>
<template>
 <div class="screen-backdrop" aria-hidden="true">
  <img :src="artUrl(art)" alt="" loading="lazy" decoding="async" :class="{loaded}" @load="loaded=true">
 </div>
</template>
<style scoped>
.screen-backdrop {position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--ship-bg)}
.screen-backdrop img {width:100%;height:100%;object-fit:cover;opacity:0}
.screen-backdrop img.loaded {opacity:1}
.screen-backdrop::after {content:'';position:absolute;inset:0;background:linear-gradient(to bottom,rgba(0,0,0,.2),rgba(0,0,0,.6))}
</style>
