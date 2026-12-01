<script setup lang="ts">
import { Button, Sheet, Toggle, decimal } from '@/shared'
import type { Tracker } from '@/api'
defineProps<{ open: boolean; wellbeing: number; mean: number | null; note: string; symptoms: Tracker[]; draft: Record<string, boolean> }>()
defineEmits<{ close: []; note: [value: string]; symptom: [id: string, checked: boolean] }>()
</script>
<template>
  <Sheet :open="open" title="Самочувствие" @close="$emit('close')">
    <div class="stack">
      <p class="muted">Самочувствие {{ wellbeing }} · среднее {{ decimal(mean) }}</p>
      <label class="field">Комментарий<textarea :value="note" class="input" rows="4" @input="$emit('note', ($event.target as HTMLTextAreaElement).value)" /></label>
      <Toggle v-for="symptom in symptoms.filter(t => t.kind === 'check')" :key="symptom.id" :label="symptom.name" :model-value="draft[symptom.id] ?? symptom.bool ?? false" @update:model-value="$emit('symptom', symptom.id, $event)" />
      <p v-if="!symptoms.length" class="muted">Симптомы можно добавить в настройках трекеров.</p>
      <p class="muted">Изменения остаются в черновике до сохранения блока.</p>
      <Button @click="$emit('close')">Готово</Button>
    </div>
  </Sheet>
</template>
