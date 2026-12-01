<script setup lang="ts">
import { Button, Sheet } from '@/shared'
import type { Tracker } from '@/api'
const value = defineModel<string | number>({ required: true })
defineProps<{ open: boolean; tracker: Tracker | null; error: string; submitting: boolean }>()
defineEmits<{ close: []; save: [] }>()
</script>
<template>
  <Sheet :open="open" :title="tracker?.name ?? 'Значение'" @close="$emit('close')">
    <form class="stack" @submit.prevent="$emit('save')">
      <label class="field">Значение {{ tracker?.unit ?? '' }}<input v-model="value" class="input" type="number" step="0.01" inputmode="decimal" required /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="submitting">Сохранить</Button>
    </form>
  </Sheet>
</template>
