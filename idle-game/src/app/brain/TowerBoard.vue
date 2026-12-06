<script setup lang="ts">
import type { TowerState,TowerCapacity,TowerBall } from '../../core'
defineProps<{board:TowerState;capacity:TowerCapacity;interactive?:boolean;selected?:number|null;mini?:boolean}>()
defineEmits<{peg:[index:number]}>()
const labels:Record<TowerBall,string>={red:'К',blue:'С',yellow:'Ж',green:'З'}
</script>
<template>
  <div class="tower-board" :class="{mini}">
    <component :is="interactive?'button':'div'" v-for="(peg,i) in board" :key="i" class="tower-peg" :class="{selected:selected===i}" :aria-label="'Штырь '+(i+1)+', '+peg.length+' из '+capacity[i]" @pointerdown.prevent="interactive&&$emit('peg',i)">
      <span class="tower-stack" :style="{height:'calc(var(--tower-ball) * '+capacity[i]+')'}">
        <span v-for="(ball,j) in peg" :key="j" class="tower-ball" :class="'ball-'+ball">{{ labels[ball] }}</span>
      </span>
      <span class="tower-base"/><span class="ship-small">{{ capacity[i] }}</span>
    </component>
  </div>
</template>
