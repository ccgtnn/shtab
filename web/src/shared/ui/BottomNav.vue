<script setup lang="ts">
import NavLinks from './NavLinks.vue'
import type { NavItem } from './types'
defineProps<{ items: NavItem[] }>()
</script>
<template><nav class="bottom-nav" aria-label="Основные разделы"><NavLinks :items="items" /></nav></template>
<style scoped>.bottom-nav { position: fixed; bottom: 0; left: 0; right: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding: var(--space-2) var(--space-2) calc(var(--space-2) + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: var(--bg); z-index: 10; }@media(min-width: 900px) { .bottom-nav { display: none; } }</style>
