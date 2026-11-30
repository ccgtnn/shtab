<script setup lang="ts">
import type { Tone } from './types'
withDefaults(defineProps<{ tone?: Tone }>(), { tone: 'purple' })
</script>
<template><span class="chip" :style="{ color: `var(--${tone})` }"><slot /></span></template>
<style scoped>.chip { display: inline-flex; border: 1px solid currentColor; border-radius: var(--radius-lg); padding: var(--space-1) var(--space-3); font-size: var(--text-sm); }</style>
