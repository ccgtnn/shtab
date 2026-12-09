<script setup lang="ts">
import type { TodaySnapshot } from '@/api'
withDefaults(defineProps<{ values: TodaySnapshot['rings'] | null; hasTrackers?: boolean; mainTaskDone?:boolean }>(), {
  hasTrackers: true,
  mainTaskDone:false,
})
const circumference = 2 * Math.PI * 31
const fraction = (value: number | undefined) => Math.max(0, Math.min(1, value ?? 0))
const rings = [
  { key: 'tasks', label: 'дела', tone: 'yellow' },
  { key: 'sleep', label: 'сон', tone: 'blue' },
  { key: 'pills', label: 'таблетки', tone: 'green' },
  { key: 'trackers', label: 'трекеры', tone: 'purple' },
] as const
</script>
<template>
  <div class="day-rings">
    <div v-for="ring in rings" :key="ring.key" class="day-ring">
      <svg
        v-if="ring.key !== 'trackers' || hasTrackers !== false"
        viewBox="0 0 80 80"
        role="img"
        :aria-label="`${ring.label}: ${values ? Math.round(values[ring.key] * 100) + '%' : 'нет данных'}${ring.key==='tasks'&&mainTaskDone?', главное дело выполнено':''}`"
      >
        <circle class="ring-track" cx="40" cy="40" r="31" />
        <circle
          cx="40"
          cy="40"
          r="31"
          class="ring-fill"
          :stroke-dasharray="`${circumference} ${circumference}`"
          :stroke-dashoffset="circumference * (1 - fraction(values?.[ring.key]))"
          :style="{
            stroke: `var(--${ring.tone})`,
            opacity: fraction(values?.[ring.key]) === 0 ? 0 : 1,
          }"
        /><text v-if="ring.key==='tasks'&&mainTaskDone" x="40" y="40" text-anchor="middle" dominant-baseline="central" font-size="28" aria-hidden="true">⭐</text></svg
      ><span v-else class="ring-empty" role="img" aria-label="трекеры: не запланированы">—</span
      ><span>{{ ring.label }}</span>
    </div>
  </div>
</template>
