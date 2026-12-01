<script setup lang="ts">
import { clock } from '../dates'
import DragSlider from './DragSlider.vue'
withDefaults(defineProps<{ modelValue: number; originalValue?: number | null; label: string; min?: number; max?: number; bounds?: boolean }>(), { min: 0, max: 1425, bounds: false })
defineEmits<{ 'update:modelValue': [value: number] }>()

</script>
<template><DragSlider :model-value="modelValue" :original-value="originalValue" :label="label" :min="min" :max="max" :step="15" tone="blue" :format-value="clock" :bounds="bounds" @update:model-value="$emit('update:modelValue', $event)" /></template>
