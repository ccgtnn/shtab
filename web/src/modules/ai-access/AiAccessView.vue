<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { aiAccessRepository, type AiConnection, type NewAiConnection } from '@/api'
import { Button, Card, Sheet, formatCalendarDate } from '@/shared'
import NewConnectionForm from './NewConnectionForm.vue'
import AuditCalls from './AuditCalls.vue'
const connections = ref<AiConnection[]>([])
const loading = ref(true), busy = ref(false), formOpen = ref(false), error = ref(''), notice = ref('')
const selected = ref<AiConnection | null>(null), retry = ref<AiConnection | null>(null)
const agentNames = { claude: 'Claude', chatgpt: 'ChatGPT', other: 'Другой' }
async function load() {
  loading.value = true; error.value = ''
  try { connections.value = await aiAccessRepository.list() }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить доступы.' }
  finally { loading.value = false }
}
async function create(value: NewAiConnection) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try { await aiAccessRepository.create(value); formOpen.value = false; await load() }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось добавить подключение.' }
  finally { busy.value = false }
}
async function revoke() {
  const connection = selected.value
  if (!connection || busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    const result = await aiAccessRepository.revoke(connection)
    // Local status is revoked even if refreshing the list subsequently fails.
    connections.value = connections.value.map((row) => row.id === connection.id ? { ...row, revokedAt: row.revokedAt ?? new Date().toISOString() } : row)
    selected.value = null; retry.value = result.grantRevoked ? null : connection
    notice.value = result.message
    await load()
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось отозвать доступ.' }
  finally { busy.value = false }
}
onMounted(load)
</script>
<template>
  <RouterLink to="/more">← Настройки</RouterLink>
  <div class="row"><h1>Доступы ИИ</h1><Button :disabled="busy || loading" @click="formOpen = true">+ Подключение</Button></div>
  <div class="stack">
    <p class="muted">Подключения имеют доступ только для чтения. После отзыва Штаб сразу перестаёт отдавать им данные.</p>
    <p v-if="loading" role="status">Загружаем подключения…</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <Button v-if="retry" :disabled="busy" @click="selected = retry">Повторить отзыв OAuth</Button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <Button v-if="error" :disabled="loading || busy" @click="load">Повторить загрузку</Button>
    <p v-if="!loading && !error && !connections.length">Подключений пока нет.</p>
    <Card v-for="connection in connections" :key="connection.id" :title="agentNames[connection.agent]">
      <div class="stack">
        <dl class="ai-details">
          <dt>client_id</dt><dd>{{ connection.clientId }}</dd>
          <dt>Режим</dt><dd>{{ connection.mode === 'ro' ? 'Только чтение' : 'Чтение; запись — позже' }}</dd>
          <dt>Создано</dt><dd>{{ formatCalendarDate(new Date(connection.createdAt)) }}</dd>
          <dt>Статус</dt><dd>{{ connection.revokedAt ? 'Отозвано' : 'Активно' }}</dd>
        </dl>
        <AuditCalls :client-id="connection.clientId" />
        <p v-if="connection.note" class="ai-note">{{ connection.note }}</p>
        <Button v-if="!connection.revokedAt" tone="red" :disabled="busy" @click="selected = connection">Отозвать</Button>
      </div>
    </Card>
  </div>
  <Sheet :open="formOpen" title="Новое подключение" @close="!busy && (formOpen = false)">
    <NewConnectionForm v-if="formOpen" :busy="busy" @save="create" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </Sheet>
  <Sheet :open="!!selected" title="Отозвать доступ?" @close="!busy && (selected = null)">
    <p>Подключение {{ selected ? agentNames[selected.agent] : '' }} перестанет получать данные Штаба. Прочитанное ранее останется у ИИ-клиента.</p>
    <p class="ai-note">{{ selected?.clientId }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="row"><Button tone="red" :disabled="busy" @click="revoke">Подтвердить отзыв</Button><Button :disabled="busy" @click="selected = null">Отмена</Button></div>
  </Sheet>
</template>
