<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { gymRepository, type GymProgress } from '@/api'
import { Button, Card, LineChart, type PlotSeries } from '@/shared'
import { message } from './useGym'
const props = defineProps<{ exerciseId: string; name: string; revision: number }>()
const data = ref<GymProgress | null>(null), error = ref(''), loading = ref(false)
let generation = 0
const x = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
const labels = computed(() => data.value?.points.map(p => ({ x: x(p.date), day: p.date, label: p.date, tooltipTitle: p.date.split('-').reverse().join('.') })) ?? [])
const series = computed<PlotSeries[]>(() => data.value ? [
  { id: 'gym', label: data.value.unit === 'kg' ? 'Вес, кг' : 'Макс. повторы', tone: 'blue', points: data.value.points.map(p => ({ x: x(p.date), y: p.value })) },
  { id: 'best', label: '★ Рекорд', tone: 'yellow', showLine: false, pointRadius: 7, pointStyle: 'star', points: data.value.points.filter(p => p.is_personal_best).map(p => ({ x: x(p.date), y: p.value })) },
] : [])
const unit = computed(() => data.value?.unit === 'kg' ? 'кг' : 'повторов')
async function load() {
  const token = ++generation
  data.value = null; error.value = ''; loading.value = true
  if (!props.exerciseId) { loading.value = false; return }
  try { const result = await gymRepository.progress(props.exerciseId); if (token === generation) data.value = result }
  catch (cause) { if (token === generation) error.value = message(cause) }
  finally { if (token === generation) loading.value = false }
}
watch([() => props.exerciseId, () => props.revision], load, { immediate: true })
onBeforeUnmount(() => generation++)
</script>
<template>
  <Card class="gym-progress">
    <div class="gym-panel-heading"><h2>Прогресс · {{ name || 'упражнение' }}</h2><span class="muted">3 месяца</span></div>
    <p v-if="loading" role="status">Загружаю график…</p>
    <p v-else-if="error" class="error" role="alert">{{ error }} <Button @click="load">Повторить</Button></p>
    <template v-else-if="data">
      <p v-if="data.personal_best" class="gym-record">★ {{ data.personal_best.value }} {{ unit }} · {{ data.personal_best.date.split('-').reverse().join('.') }}</p>
      <LineChart v-if="data.points.length" :title="`Прогресс: ${name}, ${unit}`" :series="series" :labels="labels" :x-min="x(data.from)" :x-max="x(data.to)" />
      <p v-else class="muted">За три месяца пока нет подходов.</p>
      <p class="muted">{{ data.unit === 'kg' ? 'Рабочий вес, кг' : 'Максимум повторов в одном подходе' }}</p>
    </template>
    <p v-else class="muted">Выберите упражнение.</p>
    <slot />
  </Card>
</template>
