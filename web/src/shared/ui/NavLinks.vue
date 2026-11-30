<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { NavItem } from './types'
defineProps<{ items: NavItem[] }>()
</script>
<template><RouterLink v-for="item in items" :key="item.to" :to="item.to" class="nav-link" active-class="active"><span aria-hidden="true" class="icon">{{ item.icon }}</span><span>{{ item.label }}</span></RouterLink></template>
<style scoped>.nav-link { display: flex; align-items: center; justify-content: center; flex-direction: column; gap: var(--space-1); color: var(--muted); text-decoration: none; min-height: 56px; border-radius: var(--radius-sm); padding: var(--space-2) var(--space-1); font-size: .68rem; }.active { color: var(--yellow); background: color-mix(in srgb, var(--yellow) 8%, transparent); }.icon { font-size: var(--text-lg); line-height: 1; }@media(min-width: 900px) { .nav-link { flex-direction: row; justify-content: flex-start; gap: var(--space-3); padding: var(--space-3); font-size: var(--text-sm); } }</style>
