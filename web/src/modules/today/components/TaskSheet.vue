<script setup lang="ts">
import { Button, Sheet, DragSlider } from '@/shared'
import { planLabel } from '../presentation'
const task = defineModel<{ id: string; title: string; weight: number; plan: number; editing: boolean; destination: 'today' | 'inbox' }>({ required: true })
defineProps<{ open: boolean; originalPlan: number | null; error: string; submitting: boolean }>()
defineEmits<{ close: []; save: [] }>()
</script>
<template>
  <Sheet :open="open" :title="task.editing ? 'Править дело' : task.destination === 'inbox' ? 'Новое дело в кучу' : 'Новое дело на сегодня'" @close="$emit('close')">
    <form class="stack" @submit.prevent="$emit('save')">
      <label class="field">Название<input v-model="task.title" class="input" autofocus maxlength="500" required /></label>
      <fieldset class="task-weight"><legend>Вес дела</legend><button v-for="weight in [1,2,3]" :key="weight" type="button" :aria-label="'Вес '+weight" :aria-pressed="task.weight===weight" @click="task.weight=weight">{{ '●'.repeat(weight)+'○'.repeat(3-weight) }}</button></fieldset>
      <DragSlider id="task-plan" v-model="task.plan" class="task-plan-control" label="План, минут" :min="0" :max="240" :step="5" :format-value="planLabel" tone="yellow" :original-value="originalPlan" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="submitting">Сохранить</Button>
    </form>
  </Sheet>
</template>

<style scoped>
.task-weight{display:flex;gap:8px;border:0;padding:0;margin:0}.task-weight legend{margin-bottom:8px}.task-weight button{min-width:44px;min-height:44px;border:1px solid var(--yellow);border-radius:12px;background:transparent;color:var(--yellow);font:inherit;padding:8px}.task-weight button[aria-pressed="true"]{background:var(--yellow);color:var(--bg)}
</style>
