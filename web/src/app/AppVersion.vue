<script setup lang="ts">
import { useUpdateStatus } from './pwa-updates'
const updates = useUpdateStatus()
declare const __BUILD_VERSION__: string
const buildVersion = __BUILD_VERSION__
</script>
<template>
  <section class="app-version" aria-label="Версия приложения">
    <span>Версия {{ buildVersion }}</span>
    <button type="button" class="button" :disabled="updates.checking.value" @click="updates.checkForUpdate(true)">Проверить обновления</button>
    <p v-if="updates.checking.value" role="status">Проверяю…</p>
    <p v-else-if="updates.checked.value && !updates.hasUpdate.value" role="status">Установлена последняя версия</p>
  </section>
</template>
<style scoped>
.app-version {display:grid;gap:8px;font-size:.85rem;overflow-wrap:anywhere;min-width:0;}
button {color:var(--text);background:var(--card);border:1px solid var(--border);border-radius:var(--radius);min-height:44px;padding:8px 12px;white-space:normal;cursor:pointer;}
p {margin:0;}
</style>
