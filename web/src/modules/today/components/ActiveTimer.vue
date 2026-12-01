<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { RunningTask } from '@/api'
import { timerLabel } from '../presentation'
const props = defineProps<{ task: RunningTask }>()
defineEmits<{ stop: [] }>()
const now = ref(Date.now())
const elapsed = computed(() => timerLabel(props.task.timerStartedAt, now.value))
let interval: ReturnType<typeof globalThis.setInterval> | undefined
onMounted(() => {
  interval = globalThis.setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => {
  if (interval) globalThis.clearInterval(interval)
})
</script>
<template>
  <aside class="active-timer" aria-label="Текущий таймер">
    <span class="active-timer-title">{{ task.title }}</span>
    <output aria-label="Прошло времени">{{ elapsed }}</output>
    <button type="button" @click="$emit('stop')">Стоп</button>
  </aside>
</template>
