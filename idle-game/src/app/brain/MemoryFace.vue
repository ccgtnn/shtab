<script setup lang="ts">
import { computed } from 'vue'
import type { CardFace } from '../../engines'
const props=defineProps<{face:CardFace;uid:string}>()
const paths:Record<CardFace['shape'],string>={
  circle:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20',
  square:'M3 3H21V21H3Z',triangle:'M12 2L23 21H1Z',diamond:'M12 1L23 12L12 23L1 12Z',
  star:'M12 1L15 8L23 9L17 15L19 23L12 19L5 23L7 15L1 9L9 8Z',
  hexagon:'M6 2H18L23 12L18 22H6L1 12Z',
  cross:'M8 2H16V8H22V16H16V22H8V16H2V8H8Z',
  drop:'M12 1C9 7 3 12 3 16a9 9 0 0 0 18 0C21 12 15 7 12 1Z',
}
const color=computed(()=> 'var(--memory-'+props.face.color+')')
const patternId=computed(()=> 'memory-pattern-'+props.uid)
const fill=computed(()=>props.face.pattern==='outline'?'none':props.face.pattern==='solid'?color.value:'url(#'+patternId.value+')')
const points=computed(()=>props.face.count===1?[[20,19,1]]:props.face.count===2?[[5,20,.85],[33,20,.85]]:[[20,6,.8],[5,32,.8],[35,32,.8]])
const codes:Record<CardFace['color'],string>={blue:'С',orange:'О',teal:'Б',pink:'Р',yellow:'Ж',purple:'Ф'}
</script>
<template>
  <svg viewBox="0 0 64 76" class="memory-face" aria-hidden="true">
    <defs>
      <pattern :id="patternId" width="5" height="5" patternUnits="userSpaceOnUse">
        <path v-if="face.pattern==='stripe'" d="M-1 1L1-1M0 5L5 0M4 6L6 4" :stroke="color" stroke-width="2" />
        <circle v-else cx="2.5" cy="2.5" r="1.5" :fill="color" />
      </pattern>
    </defs>
    <path v-for="(point,index) in points" :key="index" :d="paths[face.shape]" :transform="'translate('+point[0]+' '+point[1]+') scale('+point[2]+')'" :fill="fill" :stroke="color" stroke-width="1.8" stroke-linejoin="round"/>
    <text x="32" y="70" text-anchor="middle" :fill="color" font-size="12" font-weight="bold">{{ codes[face.color] }}</text>
  </svg>
</template>
