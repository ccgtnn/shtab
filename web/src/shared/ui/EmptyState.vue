<script setup lang="ts">
defineProps<{ title: string; description: string }>()
</script>
<template><div class="empty"><span aria-hidden="true">◇</span><h2>{{ title }}</h2><p class="muted">{{ description }}</p><slot /></div></template>
<style scoped>.empty { text-align: center; padding: var(--space-8); }.empty > span { display: block; color: var(--purple); font-size: 3rem; margin-bottom: var(--space-4); }.empty p { max-width: 30rem; margin-inline: auto; }</style>
