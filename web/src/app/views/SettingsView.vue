<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Card, Button, Chip, writeQueue, type PendingWrite } from '@/shared'
import { useSessionStore } from '../stores/session'
import { useSettingsStore } from '../stores/settings'
const session = useSessionStore(),
  settings = useSettingsStore()
const busy = ref(false),
  error = ref('')
const rejected = ref<PendingWrite[]>([]), rejectedError = ref('')
async function loadRejected() {
  const userId = session.session?.userId
  if (!userId) return
  try {
    const rows = await writeQueue.failed(userId)
    if (session.session?.userId === userId) rejected.value = rows
  } catch { rejectedError.value = 'Не удалось прочитать отклонённые записи.' }
}
async function dismissRejected(id: string) {
  const userId = session.session?.userId
  if (!userId) return
  try {
    await writeQueue.remove(userId, id)
    await loadRejected()
  } catch { rejectedError.value = 'Не удалось удалить локальную запись.' }
}
onMounted(() => { void loadRejected() })
async function logout() {
  busy.value = true
  error.value = ''
  try {
    await session.signOut()
  } catch {
    error.value = 'Не удалось завершить выход. Попробуйте ещё раз.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <h1>Ещё</h1>
  <div class="stack">
    <Card title="Настройки"
      ><div class="stack">
        <div class="row">
          <span>Тема</span><Chip>{{ settings.theme === 'dark' ? 'Тёмная' : settings.theme }}</Chip>
        </div>
        <a href="/shtab/idle-game/">🚀 Cognitive Ship</a>
        <RouterLink to="/more/gym">Упражнения</RouterLink>
        <RouterLink to="/more/money">Счета и долги</RouterLink>
        <RouterLink to="/more/trackers">Настройки трекеров</RouterLink
        ><RouterLink to="/more/import-history">Импорт истории</RouterLink
        ><RouterLink to="/more/ai-access">Доступы ИИ</RouterLink
        ><RouterLink to="/dev/kit">Посмотреть UI-кит</RouterLink
        ><Button tone="red" :disabled="busy" @click="logout">Выйти</Button>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </div></Card
    >
    <Card v-if="rejected.length || rejectedError" title="Неотправленные записи">
      <p class="muted">Сервер отклонил эти записи. Они сохранены только на устройстве, не повторяются автоматически. Проверьте исходные данные и внесите исправления вручную перед удалением.</p>
      <p v-if="rejectedError" role="alert" class="error">{{ rejectedError }}</p>
      <div v-for="record in rejected" :key="record.idempotency_key" class="stack">
        <strong>{{ record.queued_at.slice(0, 10) }} · {{ record.failure }}</strong>
        <details>
          <summary>Исходная запись</summary>
          <pre style="white-space: pre-wrap; overflow-wrap: anywhere">{{ JSON.stringify(record.payload, null, 2) }}</pre>
        </details>
        <Button tone="red" @click="dismissRejected(record.idempotency_key)">Удалить локальную запись</Button>
      </div>
    </Card>
    <p class="muted">Штаб</p>
  </div>
</template>
