<script setup lang="ts">
import { computed,ref } from 'vue'
import type { HeroIdentity } from '../../core'
import ScreenHeader from '../ScreenHeader.vue'
import { artUrl } from '../ship/layout'
import { eveningIndex,type EveningPhase } from '../../meta'
import { eveningPhrases } from '../evening/phrases'
import { greetingFor } from './greetings'
const props=withDefaults(defineProps<{hero:HeroIdentity;phase?:EveningPhase;nightDay?:string}>(),{phase:'day',nightDay:'1970-01-01'})
const greeting=computed(()=>props.phase==='sleep'?'Спит. Загляни утром':props.phase==='evening'?eveningPhrases[eveningIndex(props.nightDay,eveningPhrases.length,props.hero.id)]:greetingFor(props.hero.id))
defineEmits<{back:[]}>()
const loaded=ref(false)
</script>
<template>
 <section class="cabin-room" :class="{sleeping:phase==='sleep'}">
  <img class="cabin-background" :class="{loaded}" :src="artUrl('cabin-'+hero.faction)" alt="" loading="lazy" decoding="async" @load="loaded=true">
  <div class="cabin-shade" aria-hidden="true" />
  <ScreenHeader :title="'Каюта · '+hero.name" @back="$emit('back')" />
  <article class="cabin-greeting">
   <img :src="artUrl('hero-'+hero.id+'-face')" :alt="hero.name" width="92" height="92">
   <div><h3>{{ hero.name }}</h3><p>{{ greeting }}</p></div>
  </article>
 </section>
</template>
<style scoped>
.cabin-room {position:fixed;inset:var(--cabin-top,0px) 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:3;display:flex;flex-direction:column;background:#111722;color:#e6edf7;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 16px max(16px,env(safe-area-inset-left));overflow:auto}
.cabin-background,.cabin-shade {position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.cabin-background {object-fit:cover;opacity:0}.cabin-background.loaded {opacity:1}
.cabin-shade {background:linear-gradient(#0006,transparent 35%,#0008)}
.cabin-room :deep(.screen-header) {position:relative;z-index:1;margin:0 auto;width:100%;max-width:430px}
.cabin-greeting {position:relative;z-index:1;display:flex;align-items:center;gap:14px;width:100%;max-width:430px;margin:auto auto 0;padding:16px;border:1px solid #cfae6277;border-radius:18px;background:#111722d9;backdrop-filter:blur(6px)}
.cabin-greeting img {flex:none;border-radius:50%;border:2px solid #cfae62;object-fit:cover}
.cabin-greeting div {min-width:0}.cabin-greeting h3 {margin:0;color:#eed89c;font-size:1.1rem}
.cabin-greeting p {margin:8px 0 0;line-height:1.45;font-size:.94rem;overflow-wrap:anywhere}
.sleeping .cabin-background{filter:brightness(.25);transition:filter 2s ease}.sleeping .cabin-shade{background:#050a1466}.sleeping .cabin-greeting img{filter:brightness(.8)}
@media(prefers-reduced-motion:reduce){.sleeping .cabin-background{transition:none}}
@media(max-height:500px){.cabin-greeting {margin-top:24px}.cabin-room {gap:16px}}
</style>
