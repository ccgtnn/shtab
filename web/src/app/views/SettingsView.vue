<script setup lang="ts">
import AppVersion from '../AppVersion.vue'
import { onMounted, ref,watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Card, Button, Chip, writeQueue, type PendingWrite,DEFAULT_SLEEP_TARGETS } from '@/shared'
import { loadSleepTargets,saveSleepTargets } from '@/api'
import { useSessionStore } from '../stores/session'
import { useSettingsStore } from '../stores/settings'
const session = useSessionStore(),
  settings = useSettingsStore()
const busy = ref(false),
  error = ref('')
const sleepTargets=ref<{bedtime:string;wake:string}>({...DEFAULT_SLEEP_TARGETS}),sleepLoading=ref(true),sleepBusy=ref(false),sleepError=ref(''),sleepSaved=ref(false)
watch(()=>session.session?.userId,async userId=>{
  sleepLoading.value=true;sleepError.value='';sleepSaved.value=false;sleepTargets.value={...DEFAULT_SLEEP_TARGETS}
  if(!userId)return
  try{
    const result=await loadSleepTargets(userId)
    if(session.session?.userId===userId)sleepTargets.value=result
  }catch{if(session.session?.userId===userId)sleepError.value='Не удалось загрузить цели сна.'}
  finally{if(session.session?.userId===userId)sleepLoading.value=false}
},{immediate:true})
async function saveTargets(){
  const userId=session.session?.userId
  if(!userId||sleepBusy.value||sleepLoading.value)return
  sleepBusy.value=true;sleepError.value='';sleepSaved.value=false
  try{
    await saveSleepTargets(userId,sleepTargets.value)
    if(session.session?.userId===userId)sleepSaved.value=true
  }catch{if(session.session?.userId===userId)sleepError.value='Не удалось сохранить цели сна. Проверьте подключение.'}
  finally{sleepBusy.value=false}
}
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
        <form class="stack" @submit.prevent="saveTargets">
          <label class="row">Цель отбоя <input v-model="sleepTargets.bedtime" type="time" required :disabled="sleepLoading||sleepBusy"></label>
          <label class="row">Цель подъёма <input v-model="sleepTargets.wake" type="time" required :disabled="sleepLoading||sleepBusy"></label>
          <p class="muted">Включительно, по местному времени. Идеальный сон — обе цели и запись сна.</p>
          <Button :disabled="sleepLoading||sleepBusy" type="submit">Сохранить цели сна</Button>
          <p v-if="sleepError" class="error" role="alert">{{ sleepError }}</p>
          <p v-else-if="sleepSaved" role="status">Цели сна сохранены.</p>
        </form>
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
    <AppVersion />
  </div>
</template>
