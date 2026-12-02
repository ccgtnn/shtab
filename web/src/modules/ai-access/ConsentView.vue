<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { aiAccessRepository, type ConsentDetails } from '@/api'
import { Button, Card, leaveForOAuth } from '@/shared'
const route = useRoute()
const details = ref<ConsentDetails | null>(null)
const registered = ref(false), busy = ref(false), error = ref(''), registryError = ref('')
const authorizationId = computed(() => typeof route.query.authorization_id === 'string' ? route.query.authorization_id : '')
const embedded = globalThis.window.self !== globalThis.window.top
let version = 0
onBeforeUnmount(() => { version++ })
async function load() {
  const current = ++version
  busy.value = false; details.value = null; registered.value = false; error.value = ''; registryError.value = ''
  const id = authorizationId.value
  if (!id.trim()) { error.value = 'В ссылке нет authorization_id. Начните подключение из вашего ИИ-клиента заново.'; return }
  busy.value = true
  try {
    const result = await aiAccessRepository.details(id)
    if (current !== version) return
    details.value = result
    try {
      const connections = await aiAccessRepository.list()
      if (current === version) registered.value = connections.some((row) => row.clientId === result.clientId && row.revokedAt === null && row.mode === 'ro')
    } catch { if (current === version) registryError.value = 'Не удалось проверить реестр доступов. Разрешение заблокировано; попробуйте ещё раз.' }
  } catch (cause) { if (current === version) error.value = cause instanceof Error ? cause.message : 'Запрос недоступен. Начните подключение заново.' }
  finally { if (current === version) busy.value = false }
}
async function decide(approve: boolean) {
  if (busy.value || !authorizationId.value || (approve && (embedded || !registered.value))) return
  const current = version
  busy.value = true; error.value = ''
  try {
    const url = approve ? await aiAccessRepository.approve(authorizationId.value) : await aiAccessRepository.deny(authorizationId.value)
    if (current === version) leaveForOAuth(url)
  } catch (cause) {
    if (current !== version) return
    error.value = cause instanceof Error ? cause.message : 'Не удалось обработать запрос. Попробуйте ещё раз.'
    if (approve) registered.value = false
  } finally { if (current === version) busy.value = false }
}
watch(authorizationId, () => { void load() }, { immediate: true })
</script>
<template>
  <h1>Доступ ИИ</h1>
  <Card title="Запрос подключения">
    <div class="stack">
      <p v-if="busy" role="status">Проверяем запрос…</p>
      <template v-if="details">
        <h2>{{ details.clientName }}</h2>
        <dl class="ai-details">
          <dt>client_id</dt><dd>{{ details.clientId }}</dd>
          <dt>Адрес возврата</dt><dd>{{ details.redirectUri }}</dd>
          <dt>Запрошенные scopes</dt><dd>{{ details.scopes.join(', ') || 'Не указаны' }}</dd>
        </dl>
        <p v-if="embedded" class="error" role="alert">Откройте разрешение доступа в отдельном окне.</p>
        <p><strong>Только чтение</strong></p>
        <p>Будут доступны сон, оценки, трекеры, вес и дела. ИИ сможет читать данные, но не сможет их создавать, изменять или удалять.</p>
        <p class="muted">Прочитанные данные будут переданы вашему ИИ-клиенту. Не подтверждайте незнакомый запрос.</p>
        <p v-if="!registered && !busy">Сначала добавьте это подключение в Настройки → Доступы ИИ.</p>
        <RouterLink v-if="!registered" to="/more/ai-access">Открыть доступы ИИ</RouterLink>
        <p v-if="registryError" class="error" role="alert">{{ registryError }}</p>
        <div class="row">
          <Button :disabled="busy || embedded || !registered" @click="decide(true)">Разрешить</Button>
          <Button tone="red" :disabled="busy" @click="decide(false)">Отклонить</Button>
        </div>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <template v-if="error || registryError">
        <Button :disabled="busy" @click="load">Повторить проверку</Button>
        <Button v-if="!details && authorizationId" tone="red" :disabled="busy" @click="decide(false)">Отклонить</Button>
      </template>
    </div>
  </Card>
</template>
