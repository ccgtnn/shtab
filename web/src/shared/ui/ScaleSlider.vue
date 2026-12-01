<script setup lang="ts">
import DragSlider from './DragSlider.vue'
import type { Tone } from './types'
withDefaults(defineProps<{ modelValue: number; originalValue?: number | null; label: string; tone?: Tone }>(), { tone: 'yellow' })
defineEmits<{ 'update:modelValue': [value: number] }>()
</script>
<template><DragSlider :model-value="modelValue" :original-value="originalValue" :label="label" :tone="tone" :min="1" :max="10" :step="1" suffix=" / 10" @update:model-value="$emit('update:modelValue', $event)" /></template>
