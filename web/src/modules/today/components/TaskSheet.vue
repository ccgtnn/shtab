<script setup lang="ts">
import { Button, Sheet, DragSlider } from '@/shared'
import { planLabel } from '../presentation'
const task = defineModel<{ id: string; title: string; plan: number; editing: boolean; destination: 'today' | 'inbox' }>({ required: true })
defineProps<{ open: boolean; originalPlan: number | null; error: string; submitting: boolean }>()
defineEmits<{ close: []; save: [] }>()
</script>
<template>
  <Sheet :open="open" :title="task.editing ? 'Править дело' : task.destination === 'inbox' ? 'Новое дело в кучу' : 'Новое дело на сегодня'" @close="$emit('close')">
    <form class="stack" @submit.prevent="$emit('save')">
      <label class="field">Название<input v-model="task.title" class="input" autofocus maxlength="500" required /></label>
      <DragSlider id="task-plan" v-model="task.plan" class="task-plan-control" label="План, минут" :min="0" :max="240" :step="5" :format-value="planLabel" tone="yellow" :original-value="originalPlan" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="submitting">Сохранить</Button>
    </form>
  </Sheet>
</template>
