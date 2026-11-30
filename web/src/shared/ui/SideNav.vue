<script setup lang="ts">
import NavLinks from './NavLinks.vue'
import type { NavItem } from './types'
defineProps<{ items: NavItem[] }>()
</script>
<template><aside class="side-nav"><strong>Штаб<span class="muted"> / V0</span></strong><nav aria-label="Основные разделы"><NavLinks :items="items" /></nav></aside></template>
<style scoped>.side-nav { display: none; }@media(min-width: 900px) { .side-nav { display: block; position: fixed; inset: 0 auto 0 0; width: 220px; border-right: 1px solid var(--border); padding: var(--space-8) var(--space-4); }.side-nav strong { display: block; padding: var(--space-3); font-size: var(--text-lg); margin-bottom: var(--space-8); }.side-nav nav { display: grid; gap: var(--space-2); } }</style>
