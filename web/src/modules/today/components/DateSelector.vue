<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { dayTitle } from '../presentation'
import { shiftIsoDate as shiftDate } from '@/shared'
const props = defineProps<{ date: string; today: string; loading: boolean }>()
const emit = defineEmits<{ select: [date: string] }>()
const open = ref(false),
  root = ref<HTMLElement>(),
  trigger = ref<HTMLButtonElement>()
const days = computed(() =>
  props.today ? Array.from({ length: 7 }, (_, i) => shiftDate(props.today, i - 6)) : [],
)
function select(date: string) {
  open.value = false
  emit('select', date)
  trigger.value?.focus()
}
function outside(event: PointerEvent) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) open.value = false
}
function escape(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    open.value = false
    trigger.value?.focus()
  }
}
onMounted(() => {
  globalThis.addEventListener('pointerdown', outside)
  globalThis.addEventListener('keydown', escape)
})
onBeforeUnmount(() => {
  globalThis.removeEventListener('pointerdown', outside)
  globalThis.removeEventListener('keydown', escape)
})
</script>
<template>
  <div ref="root" class="date-selector">
    <div class="date-picker">
      <button
        type="button"
        aria-label="Предыдущий день"
        :disabled="!date || loading"
        @click="select(shiftDate(date, -1))"
      >
        ‹
      </button>
      <h1>
        <button
          ref="trigger"
          type="button"
          class="date-label"
          aria-controls="recent-days"
          aria-haspopup="dialog"
          :aria-expanded="open"
          :disabled="!date || loading"
          @click="open = !open"
        >
          {{ date ? dayTitle(date) : 'Сегодня' }}
        </button>
      </h1>
      <button
        type="button"
        aria-label="Следующий день"
        :disabled="!date || date >= today || loading"
        @click="select(shiftDate(date, 1))"
      >
        ›
      </button>
      <button
        v-if="date && date !== today"
        type="button"
        class="return-today"
        :disabled="loading"
        @click="select(today)"
      >
        Сегодня
      </button>
    </div>
    <div
      v-if="open"
      id="recent-days"
      class="recent-days"
      role="dialog"
      aria-label="Последние семь дней"
    >
      <button
        v-for="day in days"
        :key="day"
        type="button"
        :aria-label="dayTitle(day)"
        :aria-pressed="day === date"
        :class="{ 'calendar-today': day === today }"
        @click="select(day)"
      >
        <span>{{ dayTitle(day).split(',')[0] }}</span
        ><strong>{{ Number(day.slice(8)) }}</strong>
      </button>
    </div>
  </div>
</template>
