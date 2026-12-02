<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { gymRepository, type GymExercise, type GymVolumePoint } from '@/api'
import { Button, Card, LineChart, RangeSlider, shiftIsoDate, useChartWindow, type PlotSeries, type SliderRange } from '@/shared'
import { dateTitle, dayX } from './gymPresentation'
import { message } from './useGym'

const props = defineProps<{ today: string; catalog: GymExercise[]; revision: number }>()
const points = ref<GymVolumePoint[]>([]), error = ref(''), loading = ref(false)
const from = computed(() => props.today ? shiftIsoDate(props.today, -399) : '')
const bounds = computed<SliderRange>(() => [dayX(from.value), dayX(props.today)])
const range = useChartWindow(bounds)
const axisDate = (x: number) => dateTitle(new Date(x * 86400000).toISOString().slice(0, 10))
const series = computed<PlotSeries[]>(() => {
  const byExercise = new Map<string, GymVolumePoint[]>()
  for (const point of points.value) {
    const group = byExercise.get(point.exercise_id)
    if (group) group.push(point)
    else byExercise.set(point.exercise_id, [point])
  }
  return [...props.catalog].sort((a, b) => a.sort_order - b.sort_order).flatMap((exercise, index) => {
    const rows = byExercise.get(exercise.id)
    if (!rows?.length) return []
    const bodyweight = exercise.kind === 'bodyweight'
    return [{
      id: exercise.id, label: `${exercise.name} · ${bodyweight ? 'повторы' : 'кг'}`,
      color: `hsl(${(215 + index * 137.508) % 360} 76% 67%)`,
      dashed: bodyweight, axis: bodyweight ? 'reps' : undefined,
      points: rows.map(row => ({ x: dayX(row.date), y: bodyweight ? row.reps : row.volume_kg })),
    }]
  })
})
const labels = computed(() => [...new Set(points.value.map(point => point.date))].sort().map(day => ({
  x: dayX(day), day, label: dateTitle(day), tooltipTitle: dateTitle(day),
})))
let generation = 0
async function load() {
  const token = ++generation
  error.value = ''
  if (!props.today) { points.value = []; loading.value = false; return }
  loading.value = true
  try {
    const result = await gymRepository.volume(from.value, props.today)
    if (generation === token) points.value = result
  } catch (cause) {
    if (generation === token) error.value = message(cause)
  } finally {
    if (generation === token) loading.value = false
  }
}
watch([() => props.today, () => props.revision], load, { immediate: true })
onBeforeUnmount(() => generation++)
</script>

<template>
  <Card class="gym-volume">
    <h2>Тоннаж</h2>
    <p v-if="error" class="error" role="alert">{{ error }} <Button @click="load">Повторить</Button></p>
    <template v-if="series.length">
      <LineChart title="Тоннаж, кг и повторы" :series="series" :labels="labels" :x-min="range[0]" :x-max="range[1]" />
      <ul class="gym-volume-legend" aria-label="Легенда графика">
        <li v-for="line in series" :key="line.id"><span aria-hidden="true" :class="{ dashed: line.dashed }" :style="{ borderColor: line.color }" />{{ line.label }}</li>
      </ul>
      <RangeSlider v-model="range" label="Масштаб графика тоннажа" :min="bounds[0]" :max="bounds[1]" :format-value="axisDate" />
    </template>
    <p v-else-if="loading" class="muted" role="status">Загружаю тоннаж…</p>
    <p v-else-if="!error" class="muted">За этот период пока нет подходов.</p>
  </Card>
</template>
