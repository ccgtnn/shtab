<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Card, Button, Sheet, Toggle, draftsFor, formatLocalTime } from '@/shared'
import type { Action, Task, Tracker } from '@/api'
import { useToday } from './useToday'
import DayRings from './components/DayRings.vue'
import ActiveTimer from './components/ActiveTimer.vue'
import DateSelector from './components/DateSelector.vue'
import HealthPanel from './components/HealthPanel.vue'
import TaskList from './components/TaskList.vue'
import ActionsPanel from './components/ActionsPanel.vue'
import { actionForm, numberForm, taskForm, taskPlanInput } from './forms'
import { decimal, pillUnlockTime, planLabel } from './presentation'
const props = defineProps<{ date?: string }>()
const vm = reactive(useToday(() => props.date)),
  sheet = ref<'task' | 'action' | 'number' | 'wellbeing' | 'inbox' | 'task-menu' | null>(null),
  formError = ref(''),
  submitting = ref(false)
const task = reactive({
    id: '',
    title: '',
    plan: 0,
    editing: false,
    destination: 'today' as 'today' | 'inbox',
  }),
  action = reactive({ id: '', text: '', kind: 'good' as 'good' | 'bad', time: '' })
const formDraftKey = ref('')
const numeric = reactive({ tracker: null as Tracker | null, value: '' as string | number })

const pills = computed(() => vm.snapshot?.trackers.filter((t) => t.group === 'pills') ?? []),
  trackers = computed(
    () =>
      vm.snapshot?.trackers.filter(
        (t) => t.impact > 0 && t.group !== 'pills' && t.group !== 'symptoms',
      ) ?? [],
  ),
  symptoms = computed(() => vm.snapshot?.trackers.filter((t) => t.group === 'symptoms') ?? [])
const saveLabel = computed(
  () =>
    ({
      pending: 'ожидает обновления',
      saving: 'сохраняю…',
      saved: 'сохранено',
      draft: 'черновик',
      offline: 'на устройстве',
      error: 'не сохранено',
    })[vm.status],
)
function checked(t: Tracker) {
  return vm.entryOverrides.get(t.id)?.bool ?? t.bool ?? false
}
function trackerNumber(t: Tracker) {
  return vm.entryOverrides.get(t.id)?.number ?? t.number
}
function pillPeriod(time: string | null) {
  if (!time) return 'Без времени'
  const hour = Number(time.slice(0, 2))
  return hour < 6 ? 'Ночь' : hour < 12 ? 'Утро' : hour < 18 ? 'Обед' : 'Вечер'
}
function restoreDraft(kind: string, id: string) {
  formDraftKey.value = `form:${vm.selectedDate}:${kind}:${id}`
  if (!vm.userId) return null
  return draftsFor(vm.userId).read(
    formDraftKey.value,
    (v): v is Record<string, unknown> => !!v && typeof v === 'object',
  )
}
watch(
  [task, action, numeric],
  () => {
    if (!vm.userId || !formDraftKey.value) return
    if (sheet.value === 'task') draftsFor(vm.userId).save(formDraftKey.value, task)
    if (sheet.value === 'action') draftsFor(vm.userId).save(formDraftKey.value, action)
    if (sheet.value === 'number')
      draftsFor(vm.userId).save(formDraftKey.value, { value: numeric.value })
  },
  { deep: true },
)
function clearFormDraft() {
  sheet.value = null
  if (vm.userId && formDraftKey.value) draftsFor(vm.userId).remove(formDraftKey.value)
}
function openTask(value?: Task, destination: 'today' | 'inbox' = 'today') {
  Object.assign(task, {
    id: value?.id ?? crypto.randomUUID(),
    title: value?.title ?? '',
    plan: value?.planMin ?? 0,
    editing: !!value,
    destination,
  })
  const saved = restoreDraft('task', value?.id ?? (destination === 'today' ? 'new' : 'new:inbox'))
  if (saved) Object.assign(task, saved)
  task.plan = taskPlanInput(task.plan)
  formError.value = ''
  sheet.value = 'task'
}
function openAction(value?: Action) {
  Object.assign(action, {
    id: value?.id ?? crypto.randomUUID(),
    text: value?.text ?? '',
    kind: value?.kind ?? 'good',
    time: (
      value?.time ??
      formatLocalTime(new Date(), vm.snapshot?.settings.timezone ?? 'Asia/Yekaterinburg')
    ).slice(0, 5),
  })
  const saved = restoreDraft('action', value?.id ?? 'new')
  if (saved) Object.assign(action, saved)
  formError.value = ''
  sheet.value = 'action'
}
function openNumber(tracker: Tracker) {
  numeric.tracker = tracker
  numeric.value = trackerNumber(tracker) ?? ''
  const saved = restoreDraft('number', tracker.id)
  if (saved && 'value' in saved) numeric.value = String(saved.value ?? '')
  formError.value = ''
  sheet.value = 'number'
}
async function saveTask() {
  const parsed = taskForm.safeParse(task)
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Проверьте название'
    return
  }
  submitting.value = true
  try {
    if (
      await vm.write(
        task.editing
          ? 'task_update'
          : task.destination === 'inbox'
            ? 'task_inbox_create'
            : 'task_create',
        {
          id: task.id,
          title: parsed.data.title,
          plan_min: Number(parsed.data.plan) === 0 ? null : Number(parsed.data.plan),
        },
      )
    )
      clearFormDraft()
  } finally {
    submitting.value = false
  }
}
async function saveAction() {
  const parsed = actionForm.safeParse(action)
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Проверьте действие'
    return
  }
  submitting.value = true
  try {
    if (await vm.write('action', { id: action.id, ...parsed.data })) clearFormDraft()
  } finally {
    submitting.value = false
  }
}
async function saveNumber() {
  if (!numeric.tracker) return
  if (String(numeric.value).trim() === '') {
    formError.value = 'Введите число'
    return
  }
  const parsed = numberForm.safeParse({ value: numeric.value })
  if (!parsed.success) {
    formError.value = 'Введите число'
    return
  }
  if (numeric.tracker.kind === 'scale' && (parsed.data.value < 1 || parsed.data.value > 10)) {
    formError.value = 'Шкала от 1 до 10'
    return
  }
  submitting.value = true
  try {
    await vm.setEntry(numeric.tracker.id, parsed.data.value)
    if (!vm.pending && !vm.error) clearFormDraft()
  } finally {
    submitting.value = false
  }
}
async function taskChange(id: string, command: string, done?: boolean) {
  await vm.taskCommand(id, command, done)
}
async function moveFromInbox(id: string) {
  if (await vm.write('task_today', { id })) sheet.value = null
}
</script>
<template>
  <div class="today-page">
    <header class="today-heading">
      <DateSelector
        :date="vm.selectedDate"
        :today="vm.snapshot?.today ?? ''"
        :loading="vm.loading"
        @select="vm.selectDate"
      />
      <span class="save-indicator" :class="vm.status" role="status"
        ><i />{{ vm.loading ? 'загрузка…' : saveLabel }}</span
      >
    </header>
    <p v-if="vm.error" :class="vm.backendPending ? 'backend-notice' : 'error'" role="alert">
      {{ vm.error }} <button type="button" class="text-button" @click="vm.retry">Повторить</button>
    </p>
    <p v-if="vm.pending" class="offline-notice" role="status">
      Изменения сохранены на устройстве. Отправлю их при восстановлении связи.
    </p>
    <ActiveTimer
      v-if="vm.activeTimer"
      :task="vm.activeTimer"
      @stop="
        vm.taskCommand(
          vm.activeTimer.id,
          'task_stop',
          undefined,
          vm.activeTimer.date ?? vm.snapshot?.today,
        )
      "
    />
    <Card class="rings-panel"
      ><DayRings
        :values="vm.snapshot?.rings ?? null"
        :has-trackers="
          vm.snapshot
            ? vm.snapshot.trackers.some((t) => t.group !== 'pills' && t.impact > 0)
            : undefined
        "
    /></Card>
    <template v-if="vm.snapshot">
      <HealthPanel
        :snapshot="vm.snapshot"
        :comparison="vm.comparison"
        :period="vm.period"
        :expanded="vm.expanded"
        :health="vm.health"
        :dirty="vm.healthDirty"
        :saving="vm.healthSaving"
        @health="Object.assign(vm.health, $event)"
        @period="vm.period = $event"
        @expanded="vm.expanded = $event"
        @sleep="vm.rememberHealth('sleep')"
        @rating="vm.rememberHealth('day', $event)"
        @save="vm.saveHealth"
        @cancel="vm.cancelHealth"
        @wellbeing="sheet = 'wellbeing'"
      />
      <Card class="pills-panel"
        ><div class="panel-heading">
          <h2>Таблетки</h2>
          <span class="muted">по времени</span>
        </div>
        <p v-if="!pills.length" class="muted empty-inline">
          Нет назначенных трекеров. <RouterLink to="/more/trackers">Настроить</RouterLink>
        </p>
        <div
          v-for="pill in pills"
          :key="pill.id"
          class="pill-row"
          :class="{ unavailable: !pill.available }"
        >
          <span class="pill-period">{{ pillPeriod(pill.time) }}</span
          ><span class="pill-name"
            ><time>{{ pill.time?.slice(0, 5) ?? '—' }}</time> · {{ pill.name
            }}<small v-if="!pill.available" class="pill-lock"
              ><span role="img" aria-label="Заблокировано">🔒</span> откроется в
              {{ pillUnlockTime(pill.time) }}</small
            ></span
          ><label class="pill-switch"
            ><span class="sr-only">{{ pill.name }}</span
            ><input
              type="checkbox"
              role="switch"
              :checked="checked(pill)"
              :disabled="!pill.available"
              :title="!pill.available ? `откроется в ${pillUnlockTime(pill.time)}` : pill.name"
              @change="vm.setEntry(pill.id, ($event.target as HTMLInputElement).checked)" /><span
          /></label></div
      ></Card>
      <TaskList
        :tasks="vm.displayTasks"
        :timer-blocked="!vm.timersReady || !!vm.activeTimer"
        @change="taskChange"
        @edit="openTask"
        @reorder="vm.write('reorder', { ids: $event })"
      />
      <ActionsPanel
        :actions="vm.snapshot.actions"
        :end="vm.snapshot.actionAxisEnd"
        @edit="openAction"
      />
      <Card class="trackers-panel"
        ><div class="panel-heading"><h2>Трекеры сегодня</h2></div>
        <p v-if="!trackers.length" class="muted empty-inline">
          На эту дату ничего не запланировано.
        </p>
        <div class="tracker-capsules">
          <button
            v-for="tracker in trackers"
            :key="tracker.id"
            type="button"
            class="tracker-capsule"
            :class="{
              marked: tracker.kind === 'check' ? checked(tracker) : trackerNumber(tracker) != null,
            }"
            :aria-pressed="tracker.kind === 'check' ? checked(tracker) : undefined"
            @click="
              tracker.kind === 'check'
                ? vm.setEntry(tracker.id, !checked(tracker))
                : openNumber(tracker)
            "
          >
            {{ tracker.name
            }}<template v-if="tracker.kind !== 'check' && trackerNumber(tracker) != null">
              · {{ decimal(trackerNumber(tracker) ?? null) }} {{ tracker.unit }}</template
            >
          </button>
        </div></Card
      >
      <div class="quick-actions">
        <Button tone="blue" @click="openAction()">+ действие</Button
        ><Button tone="blue" @click="sheet = 'task-menu'">+ дело</Button>
      </div>
    </template>
    <template v-else
      ><Card
        v-for="title in ['Сон и самочувствие', 'Таблетки', 'Дела на сегодня', 'Трекеры сегодня']"
        :key="title"
        :title="title"
        class="pending-panel"
        ><p class="muted">
          {{
            vm.loading
              ? 'Загружаю…'
              : vm.backendPending
                ? 'Будет доступно после обновления базы.'
                : 'Данные пока недоступны.'
          }}
        </p></Card
      ></template
    >
    <Sheet :open="sheet === 'task-menu'" title="Добавить дело" @close="sheet = null">
      <div class="stack task-add-menu">
        <button type="button" @click="openTask()">Новое дело на сегодня</button>
        <button type="button" @click="openTask(undefined, 'inbox')">Новое дело в кучу</button>
        <button v-if="vm.snapshot?.inbox.length" type="button" @click="sheet = 'inbox'">
          Из кучи
        </button>
      </div>
    </Sheet>
    <Sheet
      :open="sheet === 'task'"
      :title="
        task.editing
          ? 'Править дело'
          : task.destination === 'inbox'
            ? 'Новое дело в кучу'
            : 'Новое дело на сегодня'
      "
      @close="sheet = null"
      ><form class="stack" @submit.prevent="saveTask">
        <label class="field"
          >Название<input
            v-model="task.title"
            class="input"
            autofocus
            maxlength="500"
            required /></label
        ><label class="field task-plan-control" for="task-plan">
          <span class="task-plan-caption"
            ><span>План</span><output for="task-plan">{{ planLabel(task.plan) }}</output></span
          >
          <input
            id="task-plan"
            v-model.number="task.plan"
            type="range"
            min="0"
            max="240"
            step="5"
            aria-label="План, минут"
            :aria-valuetext="planLabel(task.plan)"
          />
        </label>
        <p v-if="formError || vm.error" class="error" role="alert">{{ formError || vm.error }}</p>
        <Button type="submit" :disabled="submitting">Сохранить</Button>
      </form></Sheet
    >
    <Sheet :open="sheet === 'action'" title="Действие" @close="sheet = null"
      ><form class="stack" @submit.prevent="saveAction">
        <label class="field"
          >Что произошло<textarea
            v-model="action.text"
            class="input"
            maxlength="2000"
            rows="3"
            required
          /></label
        ><label class="field"
          >Вид<select v-model="action.kind" class="input">
            <option value="good">Польза</option>
            <option value="bad">Вред</option>
          </select></label
        ><label class="field"
          >Время<input v-model="action.time" class="input" type="time" required
        /></label>
        <p v-if="formError || vm.error" class="error" role="alert">{{ formError || vm.error }}</p>
        <Button type="submit" :disabled="submitting">Сохранить</Button
        ><button
          v-if="vm.snapshot?.actions.some((a) => a.id === action.id)"
          type="button"
          class="text-button error"
          @click="
            vm.write('action_delete', { id: action.id }).then((ok) => {
              if (ok) sheet = null
            })
          "
        >
          Удалить действие
        </button>
      </form></Sheet
    >
    <Sheet
      :open="sheet === 'number'"
      :title="numeric.tracker?.name ?? 'Значение'"
      @close="sheet = null"
      ><form class="stack" @submit.prevent="saveNumber">
        <label class="field"
          >Значение {{ numeric.tracker?.unit ?? ''
          }}<input
            v-model="numeric.value"
            class="input"
            type="number"
            step="0.01"
            inputmode="decimal"
            required
        /></label>
        <p v-if="formError || vm.error" class="error" role="alert">{{ formError || vm.error }}</p>
        <Button type="submit" :disabled="submitting">Сохранить</Button>
      </form></Sheet
    >
    <Sheet :open="sheet === 'wellbeing'" title="Самочувствие" @close="sheet = null"
      ><div class="stack">
        <p class="muted">
          Самочувствие {{ vm.health.wellbeing }} · среднее
          {{ decimal(vm.comparison?.wellbeing ?? null) }}
        </p>
        <label class="field"
          >Комментарий<textarea
            v-model="vm.health.note"
            class="input"
            rows="4"
            @input="vm.rememberHealth('day', 'wellbeing_note')"
          /></label
        ><Toggle
          v-for="symptom in symptoms.filter((t) => t.kind === 'check')"
          :key="symptom.id"
          :label="symptom.name"
          :model-value="vm.symptomDraft[symptom.id] ?? checked(symptom)"
          @update:model-value="vm.rememberSymptom(symptom.id, $event)"
        />
        <p v-if="!symptoms.length" class="muted">Симптомы можно добавить в настройках трекеров.</p>
        <p class="muted">Изменения остаются в черновике до сохранения блока.</p>
        <Button @click="sheet = null">Готово</Button>
      </div></Sheet
    >
    <Sheet :open="sheet === 'inbox'" title="Из кучи" @close="sheet = null"
      ><div class="stack">
        <p v-if="!vm.snapshot?.inbox.length" class="muted">В куче пока пусто.</p>
        <button
          v-for="item in vm.snapshot?.inbox ?? []"
          :key="item.id"
          type="button"
          class="inbox-choice"
          @click="moveFromInbox(item.id)"
        >
          {{ item.title }} <span>＋</span>
        </button>
      </div></Sheet
    >
  </div>
</template>
