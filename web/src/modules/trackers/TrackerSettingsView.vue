<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Button } from '@/shared'
import { useTrackerSettings } from './useTrackerSettings'
import TrackerSettingsList from './components/TrackerSettingsList.vue'
import TrackerEditorSheet from './components/TrackerEditorSheet.vue'
const {trackers,error,notice,open,busy,form,edit,dayToggle,save,archive}=useTrackerSettings()
</script>
<template>
  <div class="tracker-page">
    <header class="panel-heading">
      <h1>Настройки трекеров</h1>
      <RouterLink to="/trackers">Назад</RouterLink>
    </header>
    <div><Button class="tracker-add" @click="edit()">+ добавить</Button></div>
    <p class="muted">Настройте, что отмечать и в какие дни.</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <p v-if="notice" role="status" class="offline-notice">{{ notice }}</p>
    <TrackerSettingsList :trackers="trackers" :busy="busy" @edit="edit" @archive="archive"/>
    <TrackerEditorSheet v-model:form="form" :open="open" :title="trackers.some((t) => t.id === form.id) ? 'Править трекер' : 'Новый трекер'" :busy="busy" :error="error" @close="open=false" @save="save" @day-toggle="dayToggle"/>
  </div>
</template>
