<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Button, Icon, shiftIsoDate } from '@/shared'
import { workoutCount } from './gymPresentation'
import GymWeek from './GymWeek.vue'
import { useGym } from './useGym'
import GymBodyweight from './GymBodyweight.vue'
import './gym.css'
const props = defineProps<{ date?: string }>()
const vm = reactive(useGym(() => props.date)), router = useRouter()
const dateInput = ref<HTMLInputElement>()
const dateDisabled = computed(() => vm.loading || vm.saving || !vm.date)
const today = computed(() => vm.snapshot?.today ?? vm.original?.today ?? '')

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
    <GymWeek :date="vm.date" :today="today" :disabled="vm.loading || vm.saving" :revision="vm.revision" @select="selectDate" />
    <p v-if="vm.error" class="error" role="alert">{{ vm.error }} <Button :disabled="vm.saving" @click="vm.load(vm.date || undefined)">Повторить</Button></p>
    <p v-if="vm.pendingId" role="status">Запись на устройстве. Отправлю при восстановлении связи. <Button :disabled="vm.saving" @click="vm.flush">Отправить</Button></p>
    <RouterLink class="gym-strength Card" :to="{path: '/gym/barbell', query: {date: vm.date}}"><strong><Icon name="training" /> Силовая тренировка</strong><span class="strength-status">{{ vm.dirty ? 'Есть несохранённый черновик' : vm.snapshot?.exercises.length ? workoutCount(vm.snapshot.exercises.length, vm.snapshot.exercises.reduce((n, r) => n + r.reps.length, 0)) : 'Не записана' }}</span><span class="strength-arrow" aria-hidden="true">›</span></RouterLink>
    <GymBodyweight v-if="vm.date" :key="vm.date" :date="vm.date" :today="today" />
  </div>
</template>

<style scoped>
.gym-page {gap:var(--space-2);}
.gym-heading h1 {font-size:1.5rem;}
.gym-strength {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:var(--space-1) var(--space-3);padding:var(--space-3) var(--space-4);background:var(--card);border:1px solid var(--border);border-radius:var(--radius-lg);color:var(--text);text-decoration:none;}
.gym-strength strong {display:flex;align-items:center;gap:var(--space-2);}
.gym-strength svg {width:24px;height:24px;flex:none;}
.strength-status {grid-column:1;font-size:var(--text-sm);color:var(--muted);}
.strength-arrow {grid-column:2;grid-row:1 / 3;align-self:center;font-size:2rem;}
</style>
