<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { authRepository, bodyweightRepository, writeService, type BodyweightDay } from '@/api'
import { Button, Card, Icon, Sheet, draftsFor, writeQueue } from '@/shared'
import GymBodyweightChart from './GymBodyweightChart.vue'
const props = defineProps<{ date: string; today: string }>()
const kinds = [{ id: 'pushups', name: 'Отжимания' }, { id: 'squats', name: 'Приседания' }] as const
const rows = ref<BodyweightDay>([]), values = ref<Record<string, number>>({}), busy = ref(false), pending = ref(false), error = ref(''), editing = ref(''), chart = ref('')
const correction = ref<number | string>(0)
const correctionRow = computed(() => rows.value.find(row => row.kind === editing.value))
const correctionName = computed(() => kinds.find(kind => kind.id === editing.value)?.name ?? '')
let userId = '', disposed = false
const store = () => draftsFor(userId)
async function load() {
  try {
    userId = (await authRepository.session())?.userId ?? ''
    if (!userId || disposed) return
    for (const kind of kinds) values.value[kind.id] = store().read(`gym-bodyweight:last:${kind.id}`, (v): v is number => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 999) ?? 20
    const cached = store().read(`gym-bodyweight:day:${props.date}`, (v): v is BodyweightDay => Array.isArray(v) && v.every(r => r && ['pushups', 'squats'].includes(r.kind) && Number.isInteger(r.reps) && Number.isInteger(r.legacy)))
    if (cached) rows.value = cached
    pending.value = (await writeQueue.list(userId)).some(w => w.module === 'gym-bodyweight' && (w.payload as {date?: string}).date === props.date)
    const saved = await bodyweightRepository.day(props.date)
    store().save(`gym-bodyweight:day:${props.date}`, saved)
    const queue = (await writeQueue.list(userId)).filter(w => w.module === 'gym-bodyweight' && (w.payload as {date?: string}).date === props.date)
    if (disposed) return
    rows.value = saved
    pending.value = queue.length > 0
    for (const item of queue) {
      const op = item.payload as {kind: string; body: {exercise: string; reps: number}}
      const row = rows.value.find(r => r.kind === op.body.exercise)
      if (row) row.reps = op.kind === 'set' ? op.body.reps : row.reps + op.body.reps
    }
  } catch { if (!disposed) error.value = 'Не удалось обновить записи.' }
}
async function save(kind: string, mode: 'add' | 'set') {
  if (busy.value || !userId || props.date > props.today) return
  const reps = mode === 'set' ? correction.value : values.value[kind]
  if (!Number.isInteger(reps) || typeof reps !== 'number' || reps < (mode === 'add' ? 1 : 0) || reps > (mode === 'add' ? 999 : 9999)) { error.value = 'Проверьте число повторов.'; return }
  busy.value = true; error.value = ''
  const row = rows.value.find(r => r.kind === kind), old = row?.reps
  if (row && mode === 'add' && row.reps + reps > 9999) { error.value = 'За день можно записать до 9999 повторов.'; busy.value = false; return }
  if (row) row.reps = mode === 'add' ? row.reps + reps : reps
  try {
    const result = await writeService.submit({ id: crypto.randomUUID(), userId, module: 'gym-bodyweight', date: props.date, kind: mode, body: { exercise: kind, reps }, eventAt: new Date().toISOString() })
    pending.value = result.pending
    if (mode === 'add') store().save(`gym-bodyweight:last:${kind}`, reps)
    if (row) store().save(`gym-bodyweight:day:${props.date}`, rows.value)
    editing.value = ''
  } catch { if (row && old != null) row.reps = old; error.value = 'Не удалось записать. Проверьте число повторов.' }
  finally { globalThis.setTimeout(() => { busy.value = false }, 400) }
}
function edit(kind: string, reps: number) { editing.value = kind; correction.value = reps }
async function online() { if (userId) { await writeService.flush(userId); await load() } }
onMounted(() => { void load(); globalThis.addEventListener('online', online) })
onBeforeUnmount(() => { disposed = true; globalThis.removeEventListener('online', online) })
</script>
<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <p v-if="pending" role="status">Отправлю при связи</p>
  <Card v-for="kind in kinds" :key="kind.id" class="stack">
    <div class="row"><h2>{{ kind.name }}</h2><Button :aria-label="`График: ${kind.name}`" @click="chart = kind.id"><Icon name="overview" /></Button></div>
    <template v-for="row in rows.filter(r => r.kind === kind.id)" :key="row.kind">
      <button class="bodyweight-total" :aria-label="`Исправить: ${kind.name}`" :disabled="busy" @click="edit(kind.id, row.reps)">{{ row.reps + row.legacy }}</button>
      <small v-if="row.legacy">из них {{ row.legacy }} в тренировке</small>
    </template>
    <label>Сколько сделал<input v-model.number="values[kind.id]" type="number" inputmode="numeric" min="1" max="999" :disabled="busy" /></label>
    <Button :disabled="busy || !rows.length" @click="save(kind.id, 'add')">Добавить</Button>
  </Card>
  <Sheet v-if="editing" :open="true" :title="`Исправить: ${correctionName}`" @close="editing = ''">
    <p v-if="error" role="alert">{{ error }}</p>
    <label>Верное число<input v-model.number="correction" type="number" inputmode="numeric" min="0" max="9999" :disabled="busy" /></label>
    <p v-if="correctionRow?.legacy">Без учёта {{ correctionRow.legacy }} в тренировке</p>
    <div class="row"><Button :disabled="busy" @click="save(editing, 'set')">Сохранить</Button><Button :disabled="busy" @click="editing = ''">Отмена</Button></div>
  </Sheet>
  <GymBodyweightChart v-if="chart" :kind="chart" :name="kinds.find(k => k.id === chart)?.name ?? ''" @close="chart = ''" />
</template>
<style scoped>svg {width:24px;height:24px;} .row {justify-content:space-between;} .stack {gap:var(--space-2);}.bodyweight-total { font-size:2rem; color:var(--text); background:none; border:0; text-align:left; min-height:44px; } input { width:100%; box-sizing:border-box; } label { display:grid; gap:var(--space-2); }</style>
