<script setup lang="ts">
import { ref } from 'vue'
import { aiAccessRepository, type AiAuditCall, type AiAuditStatus } from '@/api'
import { Button } from '@/shared'

const props = defineProps<{ clientId: string }>()
const open = ref(false), loading = ref(false), error = ref('')
const calls = ref<AiAuditCall[]>([])
const labels: Record<AiAuditStatus, string> = {
  ok: 'Успешно', denied: 'Отказано', error: 'Ошибка', too_large: 'Слишком большой ответ', invalid: 'Неверный запрос',
}
async function load() {
  if (loading.value) return
  loading.value = true; error.value = ''
  try { calls.value = await aiAccessRepository.recentCalls(props.clientId) }
  catch { error.value = 'Не удалось загрузить последние вызовы.' }
  finally { loading.value = false }
}
async function toggle() {
  open.value = !open.value
  if (open.value) await load()
}
</script>
<template>
  <div class="stack">
    <Button :aria-expanded="open" @click="toggle">Последние вызовы</Button>
    <div v-if="open" class="stack">
      <p class="muted">Последние 20 вызовов. Аргументы и ответы не сохраняются.</p>
      <p v-if="loading" role="status">Загружаем вызовы…</p>
      <template v-else-if="error">
        <p role="alert">{{ error }}</p>
        <Button @click="load">Повторить</Button>
      </template>
      <template v-else>
        <p v-if="!calls.length" class="muted">Вызовов пока нет.</p>
        <ul v-else class="audit-calls" aria-label="Последние вызовы MCP">
          <li v-for="call in calls" :key="call.id" class="stack">
            <time :datetime="call.createdAt">{{ new Date(call.createdAt).toLocaleString('ru-RU') }}</time>
            <span>{{ call.tool }} · {{ labels[call.status] }} · {{ call.durationMs }} мс</span>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>
<style scoped>
.audit-calls {
  display: grid;
  gap: var(--space-3, 0.75rem);
  padding: 0;
  margin: 0;
  list-style: none;
  overflow-wrap: anywhere;
}
</style>
