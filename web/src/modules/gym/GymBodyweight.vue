<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Button, Card, Icon, Sheet, DragSlider } from '@/shared'
import GymBodyweightChart from './GymBodyweightChart.vue'
import { useBodyweight, bodyweightKinds as kinds } from './useBodyweight'
const props = defineProps<{ date: string; today: string }>()
const vm = reactive(useBodyweight(() => props.date, () => props.today))
const editing = ref(''), chart = ref(''), correction = ref<number | string>(0)
const correctionRow = computed(() => vm.rows.find(row => row.kind === editing.value))
const correctionName = computed(() => kinds.find(kind => kind.id === editing.value)?.name ?? '')
const dayLabel = computed(() => props.date === props.today ? 'Сегодня' : new Intl.DateTimeFormat('ru-RU', {day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(props.date + 'T00:00:00Z')) + ':')
function edit(kind: string, reps: number) { editing.value = kind; correction.value = reps }
async function correct() { if (await vm.save(editing.value, 'set', correction.value)) editing.value = '' }
</script>
<template>
  <p v-if="vm.error" role="alert">{{ vm.error }}</p>
  <p v-if="vm.pending" role="status">Отправлю при связи</p>
  <Card v-for="kind in kinds" :key="kind.id" class="bodyweight-card">
    <div class="bodyweight-heading"><h2>{{ kind.name }}</h2><button class="chart-button" :aria-label="`График: ${kind.name}`" @click="chart = kind.id"><Icon name="overview" /></button></div>
    <div class="bodyweight-totals"><div><strong class="week-total">{{ vm.state?.weeks[kind.id] ?? '—' }}</strong><small>за неделю</small></div><div><strong class="month-total">{{ vm.state?.months[kind.id] ?? '—' }}</strong><small>за месяц</small></div></div>
    <template v-for="row in vm.rows.filter(row => row.kind === kind.id)" :key="row.kind">
      <button class="bodyweight-total" :aria-label="`Исправить: ${kind.name}`" :disabled="vm.busy" @click="edit(kind.id, row.reps)">{{ dayLabel }} {{ row.reps + row.legacy }} <span aria-hidden="true">✎</span></button>
    </template>
    <fieldset :disabled="vm.busy || !vm.state"><DragSlider v-model="vm.values[kind.id]!" :min="1" :max="20" :step="1" :label="`Повторы: ${kind.name}`" /></fieldset>
    <Button :disabled="vm.busy || !vm.state" @click="vm.save(kind.id, 'add')">Добавить {{ vm.values[kind.id] ?? 20 }}</Button>
  </Card>
  <Sheet v-if="editing" :open="true" :title="`Исправить: ${correctionName}`" @close="editing = ''">
    <p v-if="vm.error" role="alert">{{ vm.error }}</p>
    <label>Верное число<input v-model.number="correction" type="number" inputmode="numeric" min="0" max="9999" :disabled="vm.busy" /></label>
    <p v-if="correctionRow?.legacy">Без учёта {{ correctionRow.legacy }} в тренировке</p>
    <div class="row"><Button :disabled="vm.busy" @click="correct">Сохранить</Button><Button :disabled="vm.busy" @click="editing = ''">Отмена</Button></div>
  </Sheet>
  <GymBodyweightChart v-if="chart" :kind="chart" :name="kinds.find(kind => kind.id === chart)?.name ?? ''" @close="chart = ''" />
</template>
<style scoped>
.bodyweight-card {display:grid;gap:0;padding:4px var(--space-4);}
.bodyweight-heading {display:flex;align-items:center;justify-content:space-between;}
h2 {margin:0;} svg {width:22px;height:22px;}
.chart-button {display:grid;place-items:center;width:44px;height:44px;color:var(--blue);background:none;border:0;}
.bodyweight-totals {display:flex;gap:var(--space-8);}
.bodyweight-totals strong {display:block;font-size:1.8rem;line-height:1.1;font-weight:600;}
small {color:var(--muted);font-size:.8rem;line-height:1.25;}
.bodyweight-total {min-height:44px;text-align:left;color:var(--muted);background:none;border:0;padding:0;font-size:var(--text-sm);}
fieldset :deep(.drag-slider) {display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;}
fieldset :deep(.drag-slider-heading) {grid-column:2;grid-row:1;}
fieldset :deep(.drag-slider-heading label) {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);}
fieldset :deep(.drag-slider-track) {grid-column:1;grid-row:1;}
fieldset {border:0;padding:0;margin:0;min-width:0;}
input {width:100%;box-sizing:border-box;}
</style>
