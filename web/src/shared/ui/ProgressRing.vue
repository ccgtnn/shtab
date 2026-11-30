<script setup lang="ts">
import { computed } from 'vue'
import type { Tone } from './types'
const props = withDefaults(defineProps<{ value: number; label: string; tone?: Tone }>(), { tone: 'green' })
const percentage = computed(() => Math.max(0, Math.min(100, props.value)))
</script>
<template><div class="ring" role="progressbar" :aria-label="label" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="percentage" :style="{ '--accent': `var(--${tone})` }"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track" /><circle cx="50" cy="50" r="42" pathLength="100" :stroke-dasharray="`${percentage} 100`" class="value" /></svg><span>{{ percentage }}%</span></div></template>
<style scoped>.ring { width: 100px; height: 100px; position: relative; display: grid; place-items: center; }.ring svg { position: absolute; inset: 0; transform: rotate(-90deg); }.ring circle { fill: none; stroke-width: 7; }.track { stroke: var(--border); }.value { stroke: var(--accent); stroke-linecap: round; }.ring span { color: var(--accent); font-weight: var(--weight-medium); }</style>
