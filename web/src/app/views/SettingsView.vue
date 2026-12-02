<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Card, Button, Chip } from '@/shared'
import { useSessionStore } from '../stores/session'
import { useSettingsStore } from '../stores/settings'
const session = useSessionStore(),
  settings = useSettingsStore()
const busy = ref(false),
  error = ref('')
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
        <RouterLink to="/more/gym">Упражнения</RouterLink>
        <RouterLink to="/money">Деньги</RouterLink>
        <RouterLink to="/more/trackers">Настройки трекеров</RouterLink
        ><RouterLink to="/more/import-history">Импорт истории</RouterLink
        ><RouterLink to="/more/ai-access">Доступы ИИ</RouterLink
        ><RouterLink to="/dev/kit">Посмотреть UI-кит</RouterLink
        ><Button tone="red" :disabled="busy" @click="logout">Выйти</Button>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </div></Card
    >
    <p class="muted">Штаб</p>
  </div>
</template>
