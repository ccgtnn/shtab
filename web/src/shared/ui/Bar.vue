<script setup lang="ts">
import type { Tone } from './types'
withDefaults(defineProps<{ value: number; average: number; label: string; tone?: Tone }>(), { tone: 'blue' })
const clamp = (n: number) => Math.min(100, Math.max(0, n))
</script>
<template><div class="field"><span>{{ label }} · {{ value }}%</span><div class="bar" role="meter" :aria-label="label" :aria-valuenow="clamp(value)" aria-valuemin="0" aria-valuemax="100" :aria-valuetext="`${value}%, среднее ${average}%`"><span :style="{ width: `${clamp(value)}%`, background: `var(--${tone})` }" /><i :style="{ left: `${clamp(average)}%` }" /></div><small class="muted">Среднее: {{ average }}%</small></div></template>
<style scoped>.bar { height: 10px; position: relative; background: var(--border); border-radius: var(--radius-sm); }.bar span { display: block; height: 100%; border-radius: inherit; }.bar i { position: absolute; width: 2px; top: -4px; bottom: -4px; background: var(--text); }</style>
