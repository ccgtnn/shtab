<script setup lang="ts">
import type { OverviewDay } from '@/api'
defineProps<{ days: OverviewDay[] }>()
defineEmits<{ select: [date: string] }>()
const dots = (count: number | null) => Array.from({ length: Math.min(3, count ?? 0) }, (_, index) => index)
</script>
<template><div class="actions-ribbon"><span class="muted">Действия · <i class="legend-dot good" /> польза · <i class="legend-dot bad" /> вред</span><svg v-if="days.length" :viewBox="`0 0 ${days.length * 16} 36`" role="group" aria-label="Действия по дням" preserveAspectRatio="none"><g v-for="(day, index) in days" :key="day.date" role="button" tabindex="0" :aria-label="`${day.date}: польза ${day.actionsGood ?? 0}, вред ${day.actionsBad ?? 0}`" @click="$emit('select', day.date)" @keydown.enter.prevent="$emit('select', day.date)" @keydown.space.prevent="$emit('select', day.date)"><title>{{ day.date }} · польза {{ day.actionsGood ?? 0 }}, вред {{ day.actionsBad ?? 0 }}</title><rect :x="index * 16" y="0" width="16" height="36" fill="transparent" /><circle v-for="dot in dots(day.actionsGood)" :key="`g${dot}`" :cx="index * 16 + 4 + dot * 4" cy="10" r="1.7" fill="var(--green)" /><circle v-for="dot in dots(day.actionsBad)" :key="`b${dot}`" :cx="index * 16 + 4 + dot * 4" cy="25" r="1.7" fill="var(--red)" /></g></svg><small class="muted">До трёх точек; точное число — в подсказке дня.</small></div></template>
