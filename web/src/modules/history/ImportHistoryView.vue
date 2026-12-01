<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { historyRepository, type HistoryPayload, type HistoryResult } from '@/api'
import { Card, Button } from '@/shared'
import { historyPreview, parseHistoryFile } from './forms'
const payload = shallowRef<HistoryPayload | null>(null),
  preview = ref<ReturnType<typeof historyPreview> | null>(null)
const result = ref<HistoryResult | null>(null),
  error = ref(''),
  reading = ref(false),
  busy = ref(false)
const input = ref<HTMLInputElement>()
let generation = 0,
  disposed = false
const counts = [
  { key: 'daysAdded', label: 'Дней добавлено' },
  { key: 'daysUpdated', label: 'Дней обновлено' },
  { key: 'sleepAdded', label: 'Записей сна добавлено' },
  { key: 'entriesAdded', label: 'Отметок добавлено' },
  { key: 'trackersCreated', label: 'Трекеров создано' },
  { key: 'skipped', label: 'Пропущено' },
] as const
async function choose(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0],
    id = ++generation
  payload.value = null
  preview.value = null
  result.value = null
  error.value = ''
  reading.value = false
  if (!file) return
  reading.value = true
  try {
    let text: string
    try {
      text = await file.text()
    } catch {
      throw new Error('Не удалось прочитать файл.')
    }
    if (disposed || id !== generation) return
    const data = parseHistoryFile(text)
    payload.value = data
    preview.value = historyPreview(data)
  } catch (cause) {
    if (!disposed && id === generation)
      error.value = cause instanceof Error ? cause.message : 'Не удалось прочитать файл.'
  } finally {
    if (id === generation) reading.value = false
  }
}
async function submit() {
  if (!payload.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const imported = await historyRepository.importHistory(payload.value)
    if (disposed) return
    result.value = imported
    payload.value = null
    preview.value = null
    if (input.value) input.value.value = ''
  } catch {
    if (!disposed)
      error.value = 'Не удалось завершить импорт. Проверьте подключение и повторите попытку.'
  } finally {
    busy.value = false
  }
}
onBeforeUnmount(() => {
  disposed = true
  generation++
  payload.value = null
  preview.value = null
  result.value = null
})
</script>
<template>
  <div class="history-page stack">
    <RouterLink to="/more">‹ Настройки</RouterLink>
    <h1>Импорт истории</h1>
    <Card title="История из Notion">
      <div class="stack">
        <p class="muted">Выберите JSON-файл истории. Записи сайта сохраняют приоритет.</p>
        <label class="field"
          >Файл JSON<input
            ref="input"
            type="file"
            accept=".json,application/json"
            :disabled="busy"
            @change="choose"
        /></label>
        <p class="muted">Файл используется только для импорта и не сохраняется в приложении.</p>
        <p v-if="reading" role="status">Читаю файл…</p>
        <dl v-if="preview" class="history-counts" aria-label="Предпросмотр">
          <div>
            <dt>Дней в файле</dt>
            <dd>{{ preview.days }}</dd>
          </div>
          <div>
            <dt>Диапазон дат</dt>
            <dd>
              {{ preview.start ? `${preview.start} — ${preview.end}` : 'Нет корректных дат' }}
            </dd>
          </div>
          <div>
            <dt>Трекеров</dt>
            <dd>{{ preview.trackers }}</dd>
          </div>
        </dl>
        <p v-if="preview" class="muted">Ошибочные строки будут перечислены в результате.</p>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <Button :disabled="!payload || busy || reading" @click="submit">{{
          busy ? 'Импортирую…' : 'Импортировать'
        }}</Button>
      </div>
    </Card>
    <Card v-if="result" title="Результат импорта" class="history-result" role="status">
      <dl class="history-counts">
        <div v-for="item in counts" :key="item.key">
          <dt>{{ item.label }}</dt>
          <dd>{{ result[item.key] }}</dd>
        </div>
      </dl>
      <p v-if="!result.errors.length" class="muted">Ошибок нет.</p>
      <div v-else>
        <h3>Ошибки: {{ result.errors.length }}</h3>
        <ul class="history-errors">
          <li v-for="(item, i) in result.errors" :key="i">
            {{ item.section === 'days' ? 'Дни' : item.section === 'trackers' ? 'Трекеры' : 'Файл'
            }}<template v-if="item.index"> · строка {{ item.index }}</template
            >: {{ item.message }}
          </li>
        </ul>
      </div>
    </Card>
  </div>
</template>
