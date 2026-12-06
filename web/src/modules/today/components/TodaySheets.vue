<script setup lang="ts">
import { computed, reactive, ref, watch, type Reactive } from 'vue'
import { Sheet, draftsFor, formatLocalTime, numberForm } from '@/shared'
import type { Action, Task, Tracker } from '@/api'
import type { useToday } from '../useToday'
import { actionForm, taskForm, taskPlanInput } from '../forms'
import TaskSheet from './TaskSheet.vue'
import ActionSheet from './ActionSheet.vue'
import NumberSheet from './NumberSheet.vue'
import WellbeingSheet from './WellbeingSheet.vue'
import InboxSheet from './InboxSheet.vue'
const props = defineProps<{ model: Reactive<ReturnType<typeof useToday>> }>()
const vm = props.model
const sheet = ref<'task' | 'action' | 'number' | 'wellbeing' | 'inbox' | 'task-menu' | null>(null),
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


const symptoms = computed(() => vm.snapshot?.trackers.filter(t => t.group === 'symptoms') ?? [])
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
  numeric.value = vm.entryOverrides.get(tracker.id)?.number ?? tracker.number ?? ''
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
function openInbox() { sheet.value = 'inbox' }
async function moveFromInbox(id: string) {
  if (submitting.value) return
  submitting.value = true
  try {
    if (await vm.write('task_today', { id }) && sheet.value === 'inbox') sheet.value = null
  } finally { submitting.value = false }
}
async function removeFromInbox(id: string) {
  if (submitting.value) return
  submitting.value = true
  try { await vm.write('task_delete', { id }) }
  finally { submitting.value = false }
}

defineExpose({ openTask, openAction, openNumber, openInbox, openWellbeing: () => { sheet.value = 'wellbeing' }, openTaskMenu: () => { sheet.value = 'task-menu' } })
</script>
<template>
  <Sheet :open="sheet === 'task-menu'" title="Добавить дело" @close="sheet = null">
    <div class="stack task-add-menu">
      <button type="button" @click="openTask()">Новое дело на сегодня</button>
      <button type="button" @click="openTask(undefined, 'inbox')">Новое дело в кучу</button>
      <button v-if="vm.snapshot?.inbox.length" type="button" @click="openInbox">Из кучи</button>
    </div>
  </Sheet>
  <TaskSheet :model-value="task" :open="sheet === 'task'" :original-plan="task.editing ? (vm.snapshot?.tasks.find(t => t.id === task.id)?.planMin ?? 0) : null" :error="formError || vm.error" :submitting="submitting" @close="sheet = null" @save="saveTask" />
  <ActionSheet :model-value="action" :open="sheet === 'action'" :existing="vm.snapshot?.actions.some(a => a.id === action.id) ?? false" :error="formError || vm.error" :submitting="submitting" @close="sheet = null" @save="saveAction" @remove="vm.write('action_delete', { id: action.id }).then(ok => { if (ok) sheet = null })" />
  <NumberSheet v-model="numeric.value" :tracker="numeric.tracker" :open="sheet === 'number'" :error="formError || vm.error" :submitting="submitting" @close="sheet = null" @save="saveNumber" />
  <WellbeingSheet :open="sheet === 'wellbeing'" :wellbeing="vm.health.wellbeing" :mean="vm.comparison?.wellbeing ?? null" :note="vm.health.note" :symptoms="symptoms" :draft="vm.symptomDraft" @note="vm.health.note = $event; vm.rememberHealth('day', 'wellbeing_note')" @symptom="vm.rememberSymptom" @close="sheet = null" />
  <InboxSheet :open="sheet === 'inbox'" :items="vm.snapshot?.inbox ?? []" :submitting="submitting" :error="vm.error" :pending="vm.pending" @close="sheet = null" @select="moveFromInbox" @remove="removeFromInbox" />
</template>
