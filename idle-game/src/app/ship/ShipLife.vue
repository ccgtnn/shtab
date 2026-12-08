<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref } from 'vue'
import type { SaveState } from '../../meta'
import { visibleBands,bandPosition } from './layout'
const props=defineProps<{levels:SaveState['compartments']}>()
const effects=new Set(['reactor','synchronizer','bridge','cabins','engines'])
const bands=computed(()=>visibleBands(props.levels).filter(band=>effects.has(band.id)))
const paused=ref(document.hidden)
const visibility=()=>{paused.value=document.hidden}
onMounted(()=>document.addEventListener('visibilitychange',visibility))
onBeforeUnmount(()=>document.removeEventListener('visibilitychange',visibility))
const stars=Array.from({length:10},(_,i)=>({left:(i%2?78+(i*7)%20:2+(i*7)%20)+'%',top:(3+i*17)%94+2+'%',animationDelay:i*.73+'s'}))
</script>
<template>
 <div class="ship-life" :class="{paused}" aria-hidden="true">
  <i v-for="(star,i) in stars" :key="i" class="life-star" :style="star" />
  <div v-for="band in bands" :key="band.id" class="life-band" :data-compartment="band.id" :style="bandPosition(band)">
   <i class="life-light" :class="'life-'+band.id" />
   <template v-if="band.id==='engines'"><i class="engine-flame first" /><i class="engine-flame second" /></template>
  </div>
 </div>
</template>
<style scoped>
.ship-life {position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden}
.life-band {position:absolute;transform:translateY(-50%);pointer-events:none}
.life-light {position:absolute;inset:15% 22%;border-radius:50%;opacity:.4}
.life-reactor {background:radial-gradient(ellipse,#fff0b0aa,#ffa53a66 35%,transparent 70%);animation:life-pulse 4s ease-in-out infinite alternate}
.life-synchronizer {inset:12% 28%;border:2px solid #b0e8ff88;border-top-color:transparent;box-shadow:0 0 8px #8ddcff88;animation:life-ring 18s linear infinite}
.life-bridge {inset:30% 28%;background:linear-gradient(90deg,#98eaff66,transparent,#98eaff44);animation:life-screen 5.3s ease-in-out infinite alternate}
.life-cabins {inset:25% 18%;background:radial-gradient(ellipse,#ffcf6b55,transparent 70%);animation:life-warm 7s ease-in-out infinite alternate}
.life-engines {background:radial-gradient(ellipse,#5ad9ff66,transparent 70%);animation:life-pulse 3.2s ease-in-out infinite alternate}
.engine-flame {position:absolute;top:196%;width:18%;height:50%;clip-path:polygon(8% 0,92% 0,72% 60%,50% 100%,28% 60%);background:linear-gradient(#ddffffdd,#62d9ff99 35%,#3e80ff33 70%,transparent);filter:blur(1px);transform-origin:50% 0;animation:life-flame 1.3s ease-in-out infinite alternate}
.engine-flame.first {left:11.8%}.engine-flame.second {right:12%;animation-delay:-.5s}
.life-star {position:absolute;width:2px;height:2px;border-radius:50%;background:#d6e9ff;box-shadow:0 0 4px #a1ccff;animation:life-star 4s ease-in-out infinite alternate}
.paused * {animation-play-state:paused}
@keyframes life-pulse {from{opacity:.22;transform:scale(.96)}to{opacity:.65;transform:scale(1.08)}}
@keyframes life-ring {from{transform:rotate(0deg);opacity:.3}to{transform:rotate(360deg);opacity:.6}}
@keyframes life-screen {0%,70%{opacity:.2}80%,100%{opacity:.5}}
@keyframes life-warm {from{transform:translateX(-.5px);opacity:.3}to{transform:translateX(.5px);opacity:.5}}
@keyframes life-flame {from{transform:scaleY(.85);opacity:.45}to{transform:scaleY(1.12);opacity:.8}}
@keyframes life-star {from{opacity:.2}to{opacity:.8}}
@media(prefers-reduced-motion:reduce){.ship-life * {animation:none}}
</style>
