<script setup lang="ts">
import type { Tone } from './types'
withDefaults(defineProps<{ modelValue: number; label: string; tone?: Tone }>(), { tone: 'yellow' })
defineEmits<{ 'update:modelValue': [value: number] }>()
const id = `scale-${crypto.randomUUID()}`
</script>
<template><label :for="id" class="field">{{ label }}<output :for="id">{{ modelValue }} / 10</output><input :id="id" type="range" min="1" max="10" step="1" :value="modelValue" :style="{ accentColor: `var(--${tone})` }" @input="$emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"></label></template>
<style scoped>input { width: 100%; min-height: 44px; }</style>
