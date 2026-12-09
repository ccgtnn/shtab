<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { bodyweightRepository, type BodyweightHistory } from '@/api'
import { Sheet, LineChart, RangeSlider, useChartWindow, type SliderRange, type PlotSeries } from '@/shared'
import { dayX, dateTitle, gymNumber } from './gymPresentation'
const props = defineProps<{ kind: string; name: string }>()
const emit = defineEmits<{ close: [] }>()
const period = ref('week')
const data = ref<BodyweightHistory | null>(null), stats = ref<BodyweightHistory | null>(null)
const error = ref(''), summaryError = ref('')
const points = computed(() => data.value?.points ?? [])
const bounds = computed<SliderRange>(() => [dayX(points.value[0]?.date ?? '1970-01-01'), dayX(points.value.at(-1)?.date ?? '1970-01-01')])
const range = useChartWindow(bounds)
const axis = computed<SliderRange>(() => range.value[0] === range.value[1] ? [range.value[0] - 3, range.value[1] + 3] : range.value)
const series = computed<PlotSeries[]>(() => [{ id: 'reps', label: 'Повторы', tone: 'blue', pointRadius: 5, points: points.value.map(p => ({ x: dayX(p.date), y: p.value })) }])
const labels = computed(() => points.value.map(p => ({ x: dayX(p.date), day: p.date, label: dateTitle(p.date) })))
const isoDate = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10)
let generation = 0, summaryGeneration = 0, disposed = false
let timer: ReturnType<typeof globalThis.setTimeout> | undefined
function cancelSummary() {
  summaryGeneration++
  globalThis.clearTimeout(timer)
}
function dispose() { disposed = true; generation++; cancelSummary() }
function close() { dispose(); emit('close') }
async function load() {
  if (disposed) return
  const token = ++generation
  cancelSummary()
  error.value = ''; summaryError.value = ''; data.value = null; stats.value = null
  try {
    const result = await bodyweightRepository.history(props.kind, period.value)
    if (disposed || token !== generation) return
    data.value = result; stats.value = result; range.value = [...bounds.value]
  } catch { if (!disposed && token === generation) error.value = 'Не удалось загрузить график.' }
}
watch([() => props.kind, period], load, { immediate: true })
watch(range, value => {
  cancelSummary()
  summaryError.value = ''
  if (disposed || !data.value) return
  if (value[0] === bounds.value[0] && value[1] === bounds.value[1]) { stats.value = data.value; return }
  const token = summaryGeneration, loadToken = generation
  const from = isoDate(value[0]), to = isoDate(value[1]), kind = props.kind, aggregation = period.value
  timer = globalThis.setTimeout(async () => {
    try {
      const result = await bodyweightRepository.history(kind, aggregation, from, to)
      if (!disposed && token === summaryGeneration && loadToken === generation) stats.value = result
    } catch {
      if (!disposed && token === summaryGeneration && loadToken === generation) summaryError.value = 'Не удалось обновить сводку.'
    }
  }, 250)
}, { flush: 'sync' })
onBeforeUnmount(dispose)
</script>
<template>
  <Sheet :open="true" :title="name" @close="close">
    <div class="row"><button :aria-pressed="period === 'week'" @click="period = 'week'">Недели</button><button :aria-pressed="period === 'month'" @click="period = 'month'">Месяцы</button></div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!data">Загрузка…</p>
    <p v-else-if="!points.length">Пока нет записей</p>
    <template v-else>
      <p v-if="summaryError" role="alert">{{ summaryError }}</p>
      <p>Всего за период {{ gymNumber(stats?.total ?? 0) }}</p>
      <p>В среднем в {{ period === 'week' ? 'неделю' : 'месяц' }} {{ gymNumber(stats?.average ?? 0) }}</p>
      <p>{{ period === 'week' ? 'Лучшая неделя' : 'Лучший месяц' }} {{ gymNumber(stats?.best ?? 0) }}</p>
      <LineChart title="Повторы" :series="series" :labels="labels" :x-min="axis[0]" :x-max="axis[1]" :y-min="0" />
      <RangeSlider v-model="range" label="Период повторов" :min="bounds[0]" :max="bounds[1]" :format-value="day => dateTitle(isoDate(day))" />
    </template>
  </Sheet>
</template>
