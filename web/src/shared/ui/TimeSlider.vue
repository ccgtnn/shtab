<script setup lang="ts">
import { computed } from 'vue'
defineProps<{ modelValue: number; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const id = `time-${crypto.randomUUID()}`
const display = (minutes: number) => `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`
const limits = computed(() => ({ min: 0, max: 1425, step: 15 }))
</script>
<template><label :for="id" class="field">{{ label }}<output :for="id">{{ display(modelValue) }}</output><input :id="id" type="range" v-bind="limits" :value="modelValue" :aria-valuetext="display(modelValue)" @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"></label></template>
<style scoped>input { width: 100%; min-height: 44px; accent-color: var(--blue); }</style>
