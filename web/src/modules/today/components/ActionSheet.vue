<script setup lang="ts">
import { Button, Sheet } from '@/shared'
const action = defineModel<{ id: string; text: string; kind: 'good' | 'bad'; time: string }>({ required: true })
defineProps<{ open: boolean; existing: boolean; error: string; submitting: boolean }>()
defineEmits<{ close: []; save: []; remove: [] }>()
</script>
<template>
  <Sheet :open="open" title="Действие" @close="$emit('close')">
    <form class="stack" @submit.prevent="$emit('save')">
      <label class="field">Что произошло<textarea v-model="action.text" class="input" maxlength="2000" rows="3" required /></label>
      <label class="field">Вид<select v-model="action.kind" class="input"><option value="good">Польза</option><option value="bad">Вред</option></select></label>
      <label class="field">Время<input v-model="action.time" class="input" type="time" required /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="submitting">Сохранить</Button>
      <button v-if="existing" type="button" class="text-button error" @click="$emit('remove')">Удалить действие</button>
    </form>
  </Sheet>
</template>
