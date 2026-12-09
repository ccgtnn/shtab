<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { bodyweightRepository, type BodyweightHistory } from '@/api'
import { Sheet, LineChart, RangeSlider, useChartWindow, type SliderRange, type PlotSeries } from '@/shared'
import { dateTitle, gymNumber } from './gymPresentation'
const props = defineProps<{ kind: string; name: string }>()
defineEmits<{ close: [] }>()
const period = ref('week'), data = ref<BodyweightHistory | null>(null), stats = ref<BodyweightHistory | null>(null), error = ref('')
const bounds = computed<SliderRange>(() => [0, Math.max(0, (data.value?.points.length ?? 1) - 1)])
const range = useChartWindow(bounds)
const points = computed(() => data.value?.points ?? [])
const series = computed<PlotSeries[]>(() => [{ id: 'reps', label: 'Повторы', tone: 'blue', points: points.value.map((p, x) => ({ x, y: p.value })) }])
const labels = computed(() => points.value.map((p, x) => ({ x, day: p.date, label: dateTitle(p.date) })))
let generation = 0
async function load() {
  const token = ++generation
  error.value = ''; data.value = null
  try {
    const result = await bodyweightRepository.history(props.kind, period.value)
    if (token !== generation) return
    data.value = result; stats.value = result; range.value = [...bounds.value]
  } catch { error.value = 'Не удалось загрузить график.' }
}
watch(period, load, { immediate: true })
watch(range, async value => {
  const from = points.value[value[0]]?.date, to = points.value[value[1]]?.date, token = generation
  if (!from || !to) return
  try { const result = await bodyweightRepository.history(props.kind, period.value, from, to); if (token === generation) stats.value = result } catch { error.value = 'Не удалось обновить сводку.' }
})

</script>
<template>
  <Sheet :open="true" :title="name" @close="$emit('close')">
    <div class="row"><button :aria-pressed="period === 'week'" @click="period = 'week'">Недели</button><button :aria-pressed="period === 'month'" @click="period = 'month'">Месяцы</button></div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!data">Загрузка…</p>
    <p v-else-if="!points.length">Пока нет записей</p>
    <template v-else>
      <p>Всего за период {{ gymNumber(stats?.total ?? 0) }}</p><p>В среднем в {{ period === 'week' ? 'неделю' : 'месяц' }} {{ gymNumber(stats?.average ?? 0) }}</p><p>Лучшая {{ period === 'week' ? 'неделя' : 'месяц' }} {{ gymNumber(stats?.best ?? 0) }}</p>
      <LineChart title="Повторы" :series="series" :labels="labels" :x-min="range[0]" :x-max="range[1]" />
      <RangeSlider v-model="range" label="Период повторов" :min="bounds[0]" :max="bounds[1]" :format-value="i => dateTitle(points[i]?.date ?? '')" />
    </template>
  </Sheet>
</template>
