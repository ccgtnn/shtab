<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_SLEEP_TARGETS,nightBedMinute,nightWakeMinute } from '../sleep'
import { clock } from '../dates'
import type { SleepSegment } from './types'
const props=withDefaults(defineProps<{ segments: SleepSegment[]; label?: string; targetBedtime?:string; targetWake?:string }>(), { label: 'Сон на шкале с 21:00 до 12:00',targetBedtime:DEFAULT_SLEEP_TARGETS.bedtime,targetWake:DEFAULT_SLEEP_TARGETS.wake })
const ticks=computed(()=>{
 const goals=[nightBedMinute(props.targetBedtime),nightWakeMinute(props.targetWake)]
 const fixed=[1260,1560,1740,2160].filter(m=>goals.every(g=>Math.abs(g-m)>65))
 return [...new Set([...fixed,...goals])].filter(m=>m>=1260&&m<=2160).sort((a,b)=>a-b).map(minute=>({minute,label:goals.includes(minute)?clock(minute):String((minute/60)%24)}))
})
</script>
<template><div class="sleep-visual"><svg class="sleep-visual-bar" viewBox="0 0 900 24" preserveAspectRatio="none" role="img" :aria-label="label"><rect x="0" y="0" width="900" height="24" fill="var(--track)" /><rect v-for="(segment, index) in segments" :key="index" :x="Math.max(0, segment.from - 1260)" y="0" :width="Math.max(0, Math.min(2160, segment.to) - Math.max(1260, segment.from))" height="24" :fill="['green', 'red', 'blue', 'gray'].includes(segment.tone) ? (segment.tone === 'gray' ? 'var(--sleep-gray)' : `var(--${segment.tone})`) : 'var(--track)'" /></svg><div class="sleep-visual-axis" aria-hidden="true"><span v-for="tick in ticks" :key="tick.minute" :style="{ left: `${(tick.minute - 1260) / 9}%` }">{{ tick.label }}</span></div></div></template>
<style scoped>.sleep-visual { min-width: 0; width: 100%; }.sleep-visual-bar { display: block; width: 100%; height: 12px; border-radius: var(--radius-sm); overflow: hidden; }.sleep-visual-axis { position: relative; height: 22px; color: var(--muted); font-size: .7rem; }.sleep-visual-axis span { position: absolute; transform: translateX(-50%); top: 2px; }.sleep-visual-axis span:first-child { transform: none; }.sleep-visual-axis span:last-child { transform: translateX(-100%); }</style>
