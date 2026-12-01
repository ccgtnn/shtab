<script setup lang="ts">
import DragSlider from './DragSlider.vue'
withDefaults(defineProps<{ modelValue: number; originalValue?: number | null; label: string; min?: number; max?: number; bounds?: boolean }>(), { min: 0, max: 1425, bounds: false })
defineEmits<{ 'update:modelValue': [value: number] }>()
const display = (minutes: number) => { const n = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${Math.floor(n / 60).toString().padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}` }
</script>
<template><DragSlider :model-value="modelValue" :original-value="originalValue" :label="label" :min="min" :max="max" :step="15" tone="blue" :format-value="display" :bounds="bounds" @update:model-value="$emit('update:modelValue', $event)" /></template>
