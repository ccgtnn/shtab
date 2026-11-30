<script setup lang="ts">
import type { TodaySnapshot } from '@/api'
defineProps<{ values: TodaySnapshot['rings'] | null }>()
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
        viewBox="0 0 80 80"
        role="img"
        :aria-label="`${ring.label}: ${values ? Math.round(values[ring.key] * 100) + '%' : 'нет данных'}`"
      >
        <circle class="ring-track" cx="40" cy="40" r="31" />
        <circle
          cx="40"
          cy="40"
          r="31"
          class="ring-fill"
          pathLength="1"
          :stroke-dasharray="`${values?.[ring.key] ?? 0} 1`"
          :style="{ stroke: `var(--${ring.tone})` }"
        /></svg
      ><span>{{ ring.label }}</span>
    </div>
  </div>
</template>
