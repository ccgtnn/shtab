<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { BlockBoundary, Button, Icon, shiftIsoDate } from '@/shared'
import { workoutCount } from './gymPresentation'
import { useGym } from './useGym'
import GymBodyweight from './GymBodyweight.vue'
import GymSummary from './GymSummary.vue'
import './gym.css'
const props = defineProps<{ date?: string }>()
const vm = reactive(useGym(() => props.date)), router = useRouter()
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
function openDatePicker() {
  if (dateInput.value?.showPicker) dateInput.value.showPicker()
  else dateInput.value?.focus()
}
function selectDate(date: string) { if (!date || date > today.value) return; void router.push({ path: '/gym', query: { date } }) }

</script>
<template>
  <div class="gym-page stack">
    <header class="gym-heading"><h1>Тренировки</h1><span role="status" class="gym-status" :class="{ saved: !vm.dirty && !vm.error }">● {{ vm.loading ? 'загрузка…' : vm.status }}</span></header>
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
    <RouterLink class="gym-strength Card" :to="{path: '/gym/barbell', query: {date: vm.date}}"><strong><Icon name="training" /> Силовая тренировка</strong><span>{{ vm.dirty ? 'Есть несохранённый черновик' : vm.snapshot?.exercises.length ? workoutCount(vm.snapshot.exercises.length, vm.snapshot.exercises.reduce((n, r) => n + r.reps.length, 0)) : 'Не записана' }}</span></RouterLink>
    <GymBodyweight v-if="vm.date" :key="vm.date" :date="vm.date" :today="today" />
    <BlockBoundary label="Сводка тренировок"><GymSummary :revision="vm.revision" /></BlockBoundary>
  </div>
</template>

<style scoped>.gym-strength svg {width:24px;height:24px;vertical-align:middle} .gym-strength { display:grid; gap:var(--space-3); padding:var(--space-6); background:var(--card); border:1px solid var(--border); border-radius:var(--radius-lg); color:var(--text); text-decoration:none; }</style>
