<script setup lang="ts">
defineProps<{ title?: string }>()
</script>
<template><section class="card"><h2 v-if="title">{{ title }}</h2><slot /></section></template>
<style scoped>.card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: var(--space-6); }</style>
