<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { gymRepository, type GymProgress } from '@/api'
import { Button, Card, LineChart, type PlotSeries } from '@/shared'
import { dateTitle, dayX, gymNumber } from './gymPresentation'
import { message } from './useGym'
const props = defineProps<{ exerciseIds: string[]; exerciseId: string; name: string; revision: number }>()
type ProgressEntry = { data: GymProgress } | { error: string }
const cache = shallowRef(new Map<string, ProgressEntry>())
const loading = ref(false)
const entry = computed(() => cache.value.get(props.exerciseId))
const data = computed(() => entry.value && 'data' in entry.value ? entry.value.data : null)
const error = computed(() => entry.value && 'error' in entry.value ? entry.value.error : '')
const key = computed(() => [...props.exerciseIds].sort().join(','))
let generation = 0
const labels = computed(() => data.value?.points.map(p => ({ x: dayX(p.date), day: p.date, label: p.date, tooltipTitle: dateTitle(p.date) })) ?? [])
const series = computed<PlotSeries[]>(() => data.value ? [
  { id: 'gym', label: data.value.unit === 'kg' ? 'Вес, кг' : 'Макс. повторы', tone: 'blue', points: data.value.points.map(p => ({ x: dayX(p.date), y: p.value })) },
  { id: 'best', label: '★ Рекорд', tone: 'yellow', showLine: false, pointRadius: 7, pointStyle: 'star', points: data.value.points.filter(p => p.is_personal_best).map(p => ({ x: dayX(p.date), y: p.value })) },
] : [])
const unit = computed(() => data.value?.unit === 'kg' ? 'кг' : 'повторов')
async function load() {
  const token = ++generation
  if (!props.exerciseIds.length) { cache.value = new Map(); loading.value = false; return }
  loading.value = true
  const entries = await Promise.all(props.exerciseIds.map(async id => {
    try { return [id, { data: await gymRepository.progress(id) }] as const }
    catch (cause) { return [id, { error: message(cause) }] as const }
  }))
  if (token !== generation) return
  cache.value = new Map<string, ProgressEntry>(entries)
  loading.value = false
}
watch([key, () => props.revision], load, { immediate: true })
onBeforeUnmount(() => generation++)
</script>
<template>
  <Card class="gym-progress">
    <div class="gym-panel-heading"><h2>Прогресс · {{ name || 'упражнение' }}</h2><span class="muted">3 месяца</span></div>
    <p v-if="loading && !cache.size" role="status">Загружаю графики…</p>
    <p v-else-if="error" class="error" role="alert">{{ error }} <Button @click="load">Повторить</Button></p>
    <template v-else-if="data">
      <p v-if="data.personal_best" class="gym-record">★ {{ gymNumber(data.personal_best.value) }} {{ unit }} · {{ dateTitle(data.personal_best.date) }}</p>
      <LineChart v-if="data.points.length" :title="`Прогресс: ${name}, ${unit}`" :series="series" :labels="labels" :x-min="dayX(data.from)" :x-max="dayX(data.to)" />
      <p v-else class="muted">За три месяца пока нет подходов.</p>
      <p class="muted">{{ data.unit === 'kg' ? 'Рабочий вес, кг' : 'Максимум повторов в одном подходе' }}</p>
    </template>
    <p v-else class="muted">Выберите упражнение.</p>
    <slot />
  </Card>
</template>
