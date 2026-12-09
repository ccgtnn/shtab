<script setup lang="ts">
import type { GymExercise } from '@/api'
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { BlockBoundary, Button, Card, shiftIsoDate } from '@/shared'
import { useGym } from './useGym'
import GymExerciseCard from './GymExerciseCard.vue'
import GymProgress from './GymProgress.vue'
import GymVolume from './GymVolume.vue'
import { gymNumber } from './gymPresentation'
import GymSummary from './GymSummary.vue'
import './gym.css'
const props = defineProps<{ date?: string }>()
const vm = reactive(useGym(() => props.date)), router = useRouter(), confirmClear = ref(false)
const dateInput = ref<HTMLInputElement>()
const dateDisabled = computed(() => vm.loading || vm.saving || !vm.date)
const today = computed(() => vm.snapshot?.today ?? vm.original?.today ?? '')
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const days = computed(() => {
  if (!vm.date) return []
  const day = new Date(vm.date + 'T00:00:00Z').getUTCDay()
  const monday = shiftIsoDate(vm.date, -(day + 6) % 7)
  return weekdays.map((label, i) => ({ date: shiftIsoDate(monday, i), label }))
})
const visibleRows = computed(() => vm.rows.filter(r => (r.exercise_id !== '00000000-0000-4000-8000-000000000005' || r.reps.length > 0) && (vm.editing || r.reps.length)))
function displayExercise(exercise: GymExercise): GymExercise {
  return exercise.id === '00000000-0000-4000-8000-000000000004' && exercise.kind === 'weighted' && exercise.name === 'Приседания'
    ? { ...exercise, name: 'Приседания со штангой' } : exercise
}
const volumeCatalog = computed(() => (vm.chartSource?.catalog ?? []).map(displayExercise))
const catalog = computed(() => new Map((vm.original?.catalog ?? []).map(e => [e.id, displayExercise(e)])))
const chartCatalog = computed(() => volumeCatalog.value.filter(exercise => !exercise.archived_at).sort((a, b) => a.sort_order - b.sort_order))
const progressIds = computed(() => chartCatalog.value.map(exercise => exercise.id))
const chartSelection = computed(() => chartCatalog.value.find(exercise => exercise.id === vm.selected) ?? chartCatalog.value[0])
let swipeStart: { id: number; x: number; y: number } | undefined
function startSwipe(event: InstanceType<typeof globalThis.TouchEvent>) {
  const touch = event.touches.length === 1 ? event.touches[0] : undefined
  swipeStart = touch && { id: touch.identifier, x: touch.clientX, y: touch.clientY }
}
function cancelSwipe() { swipeStart = undefined }
function finishSwipe(event: InstanceType<typeof globalThis.TouchEvent>) {
  const start = swipeStart
  cancelSwipe()
  if (!start || event.touches.length) return
  const touch = Array.from(event.changedTouches).find(t => t.identifier === start.id)
  if (!touch) return
  const dx = touch.clientX - start.x, dy = touch.clientY - start.y
  const catalog = chartCatalog.value
  if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.25 || catalog.length < 2) return
  const current = catalog.findIndex(exercise => exercise.id === chartSelection.value?.id)
  const next = (current + (dx < 0 ? 1 : -1) + catalog.length) % catalog.length
  vm.selected = catalog[next]!.id
}
function openDatePicker() {
  if (dateInput.value?.showPicker) dateInput.value.showPicker()
  else dateInput.value?.focus()
}
function selectDate(date: string) { if (!date || date > today.value) return; confirmClear.value = false; void router.push({ path: '/gym/barbell', query: { date } }) }
async function clear() { confirmClear.value = false; await vm.save(true) }
</script>
<template>
  <div class="gym-page stack">
    <header class="gym-heading"><RouterLink :to="{path: '/gym', query: {date: vm.date}}">‹ Тренировки</RouterLink><h1>Силовая тренировка</h1><span role="status" class="gym-status" :class="{ saved: !vm.dirty && !vm.error }">● {{ vm.loading ? 'загрузка…' : vm.status }}</span></header>
    <div class="gym-week-nav">
      <button type="button" class="gym-date-control" :disabled="dateDisabled" aria-label="Предыдущая неделя" @click="selectDate(shiftIsoDate(vm.date, -7))">‹</button>
      <div class="gym-date-picker">
        <button type="button" class="gym-date-control" :disabled="dateDisabled" aria-label="Выбрать дату тренировки" @click="openDatePicker">{{ vm.date ? vm.date.split('-').reverse().join('.') : 'Дата' }}</button>
        <input ref="dateInput" type="date" tabindex="-1" aria-label="Дата тренировки" :value="vm.date" :max="today" :disabled="dateDisabled" @change="selectDate(($event.target as HTMLInputElement).value)" />
      </div>
      <button type="button" class="gym-date-control" :disabled="dateDisabled || shiftIsoDate(vm.date, 7) > today" aria-label="Следующая неделя" @click="selectDate(shiftIsoDate(vm.date, 7))">›</button>
      <button v-if="vm.date !== today && today" type="button" class="gym-date-control gym-today" :disabled="dateDisabled" @click="selectDate(today)">Сегодня</button>
    </div>
    <nav class="gym-week" aria-label="Дни недели"><button v-for="day in days" :key="day.date" type="button" :aria-label="`${day.label}, ${day.date}`" :aria-pressed="day.date === vm.date" :disabled="vm.loading || vm.saving || day.date > today" @click="selectDate(day.date)"><span>{{ day.label }}</span><strong>{{ Number(day.date.slice(8)) }}</strong></button></nav>
    <p v-if="vm.error" class="error" role="alert">{{ vm.error }} <Button :disabled="vm.saving" @click="vm.load(vm.date || undefined)">Повторить</Button></p>
    <p v-if="vm.pendingId" role="status">Запись на устройстве. Отправлю при восстановлении связи. <Button :disabled="vm.saving" @click="vm.flush">Отправить</Button></p>
    <BlockBoundary label="Тренировка">
      <template v-if="vm.original">
        <Card v-if="vm.failure === 'conflict'" class="gym-conflict"><h2>Конфликт версии</h2><p>Локальные значения сохранены в карточках.</p><p v-if="!vm.snapshot">Для сравнения с серверной записью нужна связь.</p><p v-else>Серверная запись:</p><ul><li v-for="row in vm.snapshot?.exercises" :key="row.exercise_id">{{ vm.snapshot?.catalog.find(e => e.id === row.exercise_id)?.name }} · <template v-if="row.weight_kg != null">{{ gymNumber(row.weight_kg) }} кг · </template>{{ row.reps.join(' · ') }}</li></ul><p v-if="vm.snapshot && !vm.snapshot.exercises.length">На сервере тренировка снята.</p><Button :disabled="vm.locked" @click="vm.rebase">Исправить на основе актуальной версии</Button></Card>
        <p v-else-if="vm.failure" class="error" role="alert">Сервер отклонил запись. Проверьте значения и список упражнений; черновик сохранён.</p>
        <div class="stack"><template v-for="row in visibleRows" :key="vm.date + row.exercise_id"><BlockBoundary v-if="catalog.get(row.exercise_id)" :label="catalog.get(row.exercise_id)!.name"><GymExerciseCard :exercise="catalog.get(row.exercise_id)!" :row="row" :original-weight="vm.original.exercises.find(r => r.exercise_id === row.exercise_id)?.weight_kg ?? null" :editing="vm.editing" :locked="vm.locked || vm.failure === 'conflict'" :selected="vm.selected === row.exercise_id" @select="vm.selected = row.exercise_id" @change="vm.rows = vm.rows.map(r => r.exercise_id === row.exercise_id ? $event : r); vm.remember()" /></BlockBoundary></template></div>
        <div class="gym-actions row"><template v-if="vm.editing"><Button :disabled="vm.locked || vm.failure === 'conflict'" @click="vm.save()">Сохранить</Button><Button :disabled="vm.locked" @click="vm.cancel">Отмена</Button></template><Button v-else :disabled="vm.locked" @click="vm.editing = true">Изменить</Button><Button v-if="vm.snapshot?.exercises.length" tone="red" :disabled="vm.locked || vm.failure === 'conflict'" @click="confirmClear = true">Снять тренировку</Button></div>
        <Card v-if="confirmClear" role="alertdialog" aria-label="Снять тренировку целиком?"><p>Снять тренировку за {{ vm.date }} целиком? Подходы перестанут учитываться в статистике.</p><div class="row"><Button tone="red" :disabled="vm.locked" @click="clear">Да, снять тренировку</Button><Button @click="confirmClear = false">Оставить</Button></div></Card>
      </template>
      <Card v-else><p>{{ vm.loading ? 'Загружаю тренировку…' : 'Для начала редактирования нужна связь.' }}</p></Card>
    </BlockBoundary>
    <BlockBoundary label="Прогресс">
      <GymProgress :exercise-ids="progressIds" :exercise-id="chartSelection?.id ?? ''" :name="chartSelection?.name ?? ''" :revision="vm.revision" @touchstart.passive="startSwipe" @touchend.passive="finishSwipe" @touchcancel.passive="cancelSwipe">
        <nav v-if="chartCatalog.length > 1" class="gym-progress-dots" aria-label="Упражнение для графика">
          <button v-for="exercise in chartCatalog" :key="exercise.id" type="button" :aria-label="exercise.name" :aria-current="exercise.id === chartSelection?.id ? 'true' : undefined" @click="vm.selected = exercise.id" />
        </nav>
      </GymProgress>
    </BlockBoundary>
    <BlockBoundary label="Тоннаж">
      <GymVolume :today="vm.chartSource?.today ?? ''" :catalog="volumeCatalog" :revision="vm.revision" />
    </BlockBoundary>
    <BlockBoundary label="Сводка тренировок"><GymSummary :revision="vm.revision" /></BlockBoundary>
    <RouterLink to="/more/gym">Настроить упражнения</RouterLink>
  </div>
</template>
