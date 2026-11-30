<script setup lang="ts">
defineProps<{ modelValue: boolean; label: string }>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>
<template><label class="toggle"><input type="checkbox" role="switch" :checked="modelValue" @change="$emit('update:modelValue', ($event.target as HTMLInputElement).checked)"><span>{{ label }}</span></label></template>
<style scoped>.toggle { display: inline-flex; gap: var(--space-3); align-items: center; min-height: 44px; cursor: pointer; }.toggle input { width: 1.5rem; height: 1.5rem; accent-color: var(--purple); }</style>
