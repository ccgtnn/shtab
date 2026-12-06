<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  authRepository,
  todayRepository,
  writeService,
  type Tracker,
  type WriteOperation,
} from '@/api'
import { Button, Card, Sheet, draftsFor } from '@/shared'
import { trackerForm } from './forms'
import { trackerGroups } from './trackerLabels'
const trackers = ref<Tracker[]>([]),
  userId = ref(''),
  today = ref(''),
  error = ref(''),
  notice = ref(''),
  open = ref(false),
  busy = ref(false)
const initial = () => ({
  id: crypto.randomUUID(),
  name: '',
  kind: 'check' as Tracker['kind'],
  group: 'habits' as Tracker['group'],
  impact: 1,
  scheduleType: 'daily' as Tracker['scheduleType'],
  scheduleDays: [] as number[],
  intervalDays: 3,
  time: '',
  unit: '',
  startsOn: '',
})
const draftKey = ref('tracker:new')
const form = reactive(initial()),
  weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const kinds = { check: 'Переключатель', number: 'Число', scale: 'Шкала' },
  groups = trackerGroups
const groupedTrackers = computed(() =>
  Object.entries(groups)
    .map(([key, label]) => ({
      key,
      label,
      items: trackers.value.filter((tracker) => tracker.group === key),
    }))
    .filter((group) => group.items.length),
)
async function load() {
  try {
    const session = await authRepository.session()
    if (!session) return
    userId.value = session.userId
    const result = await writeService.flush(userId.value)
    notice.value = result.pending
      ? 'Есть записи на устройстве, ожидающие отправки.'
      : result.errors.size
        ? 'Часть записей не отправлена. Проверьте «Ещё → Неотправленные записи».'
        : ''
    trackers.value = await todayRepository.trackers()
    try {
      today.value = (await todayRepository.load()).today
    } catch {
      /* SQL may still be on review. The tracker list remains readable. */
    }
  } catch {
    error.value = 'Не удалось загрузить трекеры. Проверьте подключение.'
  }
}
function edit(tracker?: Tracker) {
  draftKey.value = tracker ? `tracker:${tracker.id}` : 'tracker:new'
  Object.assign(
    form,
    initial(),
    tracker
      ? {
          id: tracker.id,
          name: tracker.name,
          kind: tracker.kind,
          group: tracker.group,
          impact: tracker.impact,
          scheduleType: tracker.scheduleType,
          scheduleDays: [...tracker.scheduleDays],
          intervalDays: tracker.intervalDays ?? 3,
          time: tracker.time?.slice(0, 5) ?? '',
          unit: tracker.unit ?? '',
          startsOn: tracker.startsOn,
        }
      : { startsOn: today.value },
  )
  const saved = userId.value
    ? draftsFor(userId.value).read(
        draftKey.value,
        (v): v is Record<string, unknown> => !!v && typeof v === 'object',
      )
    : null
  if (saved) Object.assign(form, saved)
  error.value = ''
  open.value = true
}
watch(
  form,
  () => {
    if (open.value && userId.value) draftsFor(userId.value).save(draftKey.value, form)
  },
  { deep: true },
)
function dayToggle(day: number) {
  form.scheduleDays = form.scheduleDays.includes(day)
    ? form.scheduleDays.filter((d) => d !== day)
    : [...form.scheduleDays, day]
}
async function send(body: WriteOperation['body']) {
  const op: WriteOperation = {
    id: crypto.randomUUID(),
    userId: userId.value,
    date: today.value || form.startsOn,
    kind: 'tracker',
    body,
    eventAt: new Date().toISOString(),
    module: 'tracker-v1a',
  }
  const result = await writeService.submit(op)
  notice.value = result.pending
    ? 'Изменения сохранены на устройстве. Отправлю после обновления базы или восстановления связи.'
    : ''
  return !result.pending
}
async function save() {
  const result = trackerForm.safeParse(form)
  if (!result.success) {
    error.value = result.error.issues[0]?.message ?? 'Проверьте поля'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const v = result.data
    const confirmed = await send({
      id: form.id,
      name: v.name,
      kind: v.kind,
      grp: v.group,
      impact: v.impact,
      schedule_type: v.scheduleType,
      schedule_days: ['weekdays', 'weekly'].includes(v.scheduleType) ? v.scheduleDays : [],
      interval_days: ['interval', 'after_done'].includes(v.scheduleType) ? v.intervalDays : null,
      time_of_day: v.time || null,
      unit: v.unit || null,
      starts_on: v.startsOn,
    })
    if (confirmed) {
      draftsFor(userId.value).remove(draftKey.value)
      open.value = false
      await load()
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить'
  } finally {
    busy.value = false
  }
}
async function archive(tracker: Tracker) {
  busy.value = true
  error.value = ''
  try {
    if (await send({ id: tracker.id, command: 'archive' })) await load()
  } catch {
    error.value = 'Не удалось отправить трекер в архив.'
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  void load()
  globalThis.addEventListener('online', load)
})
onBeforeUnmount(() => globalThis.removeEventListener('online', load))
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
    <Card v-if="!trackers.length"><p class="muted">Трекеров пока нет.</p></Card>
    <Card
      v-for="group in groupedTrackers"
      :key="group.key"
      :title="group.label"
      class="tracker-group"
    >
      <div v-for="tracker in group.items" :key="tracker.id" class="tracker-settings-row">
        <button type="button" class="tracker-edit" @click="edit(tracker)">
          <strong>{{ tracker.name }}</strong
          ><span class="muted"
            >{{ groups[tracker.group] }} · {{ kinds[tracker.kind] }} · влияние
            {{ tracker.impact > 0 ? '+' : '' }}{{ tracker.impact
            }}<template v-if="tracker.time"> · {{ tracker.time.slice(0, 5) }}</template></span
          ><span class="muted">{{
            tracker.scheduleType === 'daily'
              ? 'Каждый день'
              : tracker.scheduleType === 'interval'
                ? `Интервал: ${tracker.intervalDays} дн.`
                : tracker.scheduleType === 'after_done'
                  ? `После выполнения: ${tracker.intervalDays} дн.`
                  : tracker.scheduleDays.map((d) => weekdays[d - 1]).join(', ')
          }}</span></button
        ><button
          class="text-button"
          type="button"
          :disabled="busy"
          :aria-label="`В архив: ${tracker.name}`"
          @click="archive(tracker)"
        >
          В архив
        </button>
      </div></Card
    >
    <Sheet
      :open="open"
      :title="trackers.some((t) => t.id === form.id) ? 'Править трекер' : 'Новый трекер'"
      @close="open = false"
      ><form class="stack" @submit.prevent="save">
        <label class="field"
          >Название<input v-model="form.name" class="input" maxlength="200" required
        /></label>
        <div class="form-columns">
          <label class="field"
            >Тип<select v-model="form.kind" class="input">
              <option value="check">Переключатель</option>
              <option value="number">Число</option>
              <option value="scale">Шкала 1–10</option>
            </select></label
          ><label class="field"
            >Группа<select v-model="form.group" class="input" aria-label="Группа">
              <option v-for="(label, key) in groups" :key="key" :value="key">{{ label }}</option>
            </select></label
          >
        </div>
        <label class="field"
          >Влияние −3…+3<input
            v-model.number="form.impact"
            class="input"
            type="number"
            min="-3"
            max="3"
            step="1"
            required /></label
        ><label class="field"
          >Расписание<select v-model="form.scheduleType" class="input">
            <option value="daily">Каждый день</option>
            <option value="weekdays">Выбранные дни недели</option>
            <option value="weekly">Еженедельно</option>
            <option value="interval">Каждые N дней</option>
            <option value="after_done">Через N дней после выполнения</option>
          </select></label
        >
        <label v-if="form.scheduleType === 'interval' || form.scheduleType === 'after_done'" class="field">
          Интервал (дней)<input v-model.number="form.intervalDays" class="input" type="number" min="1" max="3650" step="1" required />
          <span v-if="form.scheduleType === 'after_done'" class="muted">После пропуска трекер остаётся доступен до выполнения.</span>
        </label>
        <fieldset v-if="form.scheduleType === 'weekdays' || form.scheduleType === 'weekly'" class="weekday-field">
          <legend>Дни недели</legend>
          <button
            v-for="(day, index) in weekdays"
            :key="day"
            type="button"
            :aria-pressed="form.scheduleDays.includes(index + 1)"
            @click="dayToggle(index + 1)"
          >
            {{ day }}
          </button>
        </fieldset>
        <div class="form-columns">
          <label class="field">Время<input v-model="form.time" class="input" type="time" /></label
          ><label class="field"
            >Единица<input v-model="form.unit" class="input" maxlength="40" placeholder="кг, мин…"
          /></label>
        </div>
        <label class="field"
          >Начало<input v-model="form.startsOn" class="input" type="date" required
        /></label>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <Button type="submit" :disabled="busy">Сохранить</Button>
      </form></Sheet
    >
  </div>
</template>
