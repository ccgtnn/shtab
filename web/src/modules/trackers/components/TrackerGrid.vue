<script setup lang="ts">
import { computed } from 'vue'
import type { TrackerCell, TrackerStats } from '@/api'
import { cellColor } from '../trackerDashboardPresentation'
import { shiftIsoDate as dateShift } from '@/shared'
const props = defineProps<{ tracker: TrackerStats; cells: TrackerCell[]; from: string; today: string; busy?: boolean; lockedToday?: boolean; loading?: boolean }>()
const emit = defineEmits<{ select: [cell: TrackerCell] }>()
const values = computed(() => props.cells.filter(c => c.state === 'done' && c.number != null).map(c => c.number!))
const slots = computed(() => {
  const byDate = new Map(props.cells.map(c => [c.date, c]))
  return Array.from({ length: 84 }, (_, n) => { const date = dateShift(props.from, n); return { date, cell: byDate.get(date) } })
})
function label(cell: TrackerCell) {
  const state = { done: 'выполнено', missed: 'пропуск', unmarked: 'не отмечено', not_due: 'не запланировано', future: 'будущий день' }[cell.state]
  return `${props.tracker.name}, ${cell.date}: ${cell.number == null ? state : cell.number}${cell.note ? ` · ${cell.note}` : ''}${cell.date === props.today && props.lockedToday ? ' · пока недоступно' : ''}`
}
</script>
<template><div class="tracker-history" :aria-busy="loading"><div class="tracker-weekdays" aria-hidden="true"><span v-for="day in ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']" :key="day">{{ day }}</span></div><div class="tracker-grid" role="group" :aria-label="`12 недель: ${tracker.name}`"><template v-for="slot in slots" :key="slot.date"><button v-if="slot.cell && slot.date <= today && slot.cell.state !== 'future'" type="button" class="tracker-cell" :class="slot.cell.state" :data-date="slot.date" :data-state="slot.cell.state" :style="{ background: cellColor(slot.cell, tracker.group, values) }" :aria-label="label(slot.cell)" :title="label(slot.cell)" :disabled="busy || slot.cell.state === 'not_due' || (slot.date === today && lockedToday)" @click="emit('select', slot.cell)" /><span v-else class="tracker-cell-blank" aria-hidden="true" /></template></div></div></template>
