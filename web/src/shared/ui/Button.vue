<script setup lang="ts">
import type { Tone } from './types'
withDefaults(defineProps<{ tone?: Tone; type?: 'button' | 'submit' | 'reset'; disabled?: boolean }>(), { tone: 'yellow', type: 'button', disabled: false })
</script>
<template><button :type="type" :disabled="disabled" class="button" :style="{ '--accent': `var(--${tone})` }"><slot /></button></template>
<style scoped>.button { min-height: 44px; border-radius: var(--radius-sm); padding: var(--space-2) var(--space-4); background: color-mix(in srgb, var(--accent) 14%, var(--card)); border: 1px solid color-mix(in srgb, var(--accent) 50%, var(--border)); color: var(--accent); font-weight: var(--weight-medium); }</style>
