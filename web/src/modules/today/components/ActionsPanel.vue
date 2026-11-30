<script setup lang="ts">
import { ref } from 'vue'
import { Card } from '@/shared'
import type { Action } from '@/api'
import { position } from '../presentation'
defineProps<{ actions: Action[]; end: number }>()
defineEmits<{ edit: [action: Action] }>()
const selected = ref<string | null>(null)
</script>
<template>
  <Card v-if="actions.length" class="actions-panel"
    ><div class="panel-heading">
      <h2>Действия</h2>
      <span class="muted">за день</span>
    </div>
    <div class="actions-timeline">
      <div
        v-for="action in actions"
        :key="action.id"
        class="action-point"
        :style="{ left: position(action.minute, 480, end) }"
      >
        <button
          v-if="actions.length <= 2 || selected === action.id"
          class="action-label"
          type="button"
          :style="{ color: action.kind === 'good' ? 'var(--green)' : 'var(--red)' }"
          @click="$emit('edit', action)"
        >
          {{ action.text }} <span>{{ action.time.slice(0, 5) }}</span></button
        ><button
          class="action-dot"
          type="button"
          :aria-label="`${action.text}, ${action.time.slice(0, 5)}`"
          :aria-expanded="selected === action.id"
          :style="{ '--point-color': action.kind === 'good' ? 'var(--green)' : 'var(--red)' }"
          @click="selected = selected === action.id ? null : action.id"
        />
      </div>
      <div class="action-line" />
    </div>
    <div class="actions-axis">
      <span>08</span><span>12</span><span>16</span><span>20</span><span>24</span
      ><span>{{ String((end - 1440) / 60).padStart(2, '0') }}</span>
    </div></Card
  >
</template>
