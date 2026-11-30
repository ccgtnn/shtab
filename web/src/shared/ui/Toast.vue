<script setup lang="ts">
defineProps<{ message: string }>()
defineEmits<{ close: [] }>()
</script>
<template><div class="toast" role="status"><span>{{ message }}</span><button aria-label="Скрыть уведомление" @click="$emit('close')">×</button></div></template>
<style scoped>.toast { position: fixed; bottom: 6rem; left: 50%; transform: translateX(-50%); z-index: 20; display: flex; gap: var(--space-4); align-items: center; width: max-content; max-width: 90vw; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); padding: var(--space-3) var(--space-4); box-shadow: var(--shadow); }.toast button { color: var(--text); background: transparent; border: 0; min-height: 44px; min-width: 44px; }</style>
