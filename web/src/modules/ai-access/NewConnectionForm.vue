<script setup lang="ts">
import { ref } from 'vue'
import { z } from 'zod'
import type { NewAiConnection } from '@/api'
import { Button } from '@/shared'
defineProps<{ busy: boolean }>()
const emit = defineEmits<{ save: [value: NewAiConnection] }>()
const clientId = ref(''), agent = ref('claude'), note = ref(''), error = ref('')
const schema = z.object({ clientId: z.string().trim().min(1).max(2048), agent: z.enum(['claude', 'chatgpt', 'other']), note: z.string().max(2000) })
function submit() {
  const parsed = schema.safeParse({ clientId: clientId.value, agent: agent.value, note: note.value })
  if (!parsed.success) { error.value = 'Укажите client_id и агента; заметка — до 2000 символов.'; return }
  error.value = ''; emit('save', parsed.data)
}
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <label class="field">client_id<input v-model="clientId" class="input" autocomplete="off" spellcheck="false" required :disabled="busy"></label>
    <p class="muted">Идентификатор зарегистрированного OAuth-клиента. Секрет клиента и токены сюда не вводятся.</p>
    <label class="field">Агент<select v-model="agent" class="input" :disabled="busy"><option value="claude">Claude</option><option value="chatgpt">ChatGPT</option><option value="other">Другой</option></select></label>
    <label class="field">Режим<select class="input" value="ro" :disabled="busy"><option value="ro">Только чтение</option><option value="rw" disabled>Чтение и запись — позже</option></select></label>
    <label class="field">Заметка<textarea v-model="note" class="input" rows="3" maxlength="2000" :disabled="busy" /></label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <Button type="submit" :disabled="busy">Добавить</Button>
  </form>
</template>
