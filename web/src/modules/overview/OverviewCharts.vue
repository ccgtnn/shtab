<script setup lang="ts">
import { reactive, toRef } from 'vue'
import type { OverviewDay } from '@/api'
import { useOverviewCharts } from './useOverviewCharts'
import OverviewHealthChart from './OverviewHealthChart.vue'
import OverviewSleep from './OverviewSleep.vue'
import OverviewWeight from './OverviewWeight.vue'
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ select: [day: OverviewDay] }>()
const vm = reactive(useOverviewCharts(toRef(props, 'today')))
function select(date: string) { const day = vm.history.find(day => day.date === date); if (day) emit('select', day) }
</script>
<template>
  <div class="overview-charts stack">
    <slot name="chart" :model="vm" :select="select"><OverviewHealthChart :today="today" :model="vm" @select="select" /></slot>
    <slot name="sleep" :model="vm"><OverviewSleep :today="today" :model="vm" @select="emit('select', $event)" /></slot>
    <slot name="weight" :model="vm" :select="select"><OverviewWeight :today="today" :model="vm" @select="select" /></slot>
  </div>
</template>
