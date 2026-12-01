<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Card, LineChart, Toast, decimal, RangeSlider, type SliderRange } from '@/shared'
import { buildAnalysisPrompt, chartLines, healthSeries, plotLabels, dayX, axisDate } from './chartPresentation'
import { useChartWindow } from './useChartWindow'
import type { OverviewChartsModel } from './chartModels'
import ActionsRibbon from './ActionsRibbon.vue'
const props = defineProps<{ today: string; model: OverviewChartsModel }>()
const emit = defineEmits<{ select: [date: string] }>()
const vm = props.model
const source = ref('health')
const sources = [{ key: 'health', label: 'Самочувствие', available: true }, { key: 'trackers', label: 'Трекеры', available: false }, { key: 'finance', label: 'Финансы', available: false }, { key: 'training', label: 'Тренировки', available: false }]
function chooseSource(event: Event) {
  const input = event.target as HTMLSelectElement
  source.value = sources.find(item => item.key === input.value && item.available)?.key ?? 'health'
  input.value = source.value
}
const message = ref(''), copying = ref(false)
const health = computed(() => healthSeries(vm.days, vm.selected)), labels = computed(() => plotLabels(vm.days))
const healthBounds = computed<SliderRange>(() => props.today ? [dayX(vm.from || props.today), dayX(props.today)] : [0, 0])
const healthRange = useChartWindow(healthBounds)
const visibleDays = computed(() => vm.days.filter(day => dayX(day.date) >= healthRange.value[0] && dayX(day.date) <= healthRange.value[1]))
const hasHealth = computed(() => health.value.some(series => series.points.some(point => point.y != null && point.x >= healthRange.value[0] && point.x <= healthRange.value[1])))
function select(date: string) { emit('select', date) }
async function copyPrompt() {
  if (copying.value || vm.loading || !vm.selected.length) return
  copying.value = true
  try {
    await globalThis.navigator.clipboard.writeText(buildAnalysisPrompt(vm.from, props.today, vm.days, vm.selected, vm.averages))
    message.value = 'Скопировано'
  } catch { message.value = 'Не удалось скопировать. Разрешите доступ к буферу обмена.' }
  finally { copying.value = false }
}
</script>
<template>
    <Card><div class="chart-heading chart-main-heading"><h2>График</h2><select :value="source" class="input chart-source" aria-label="Источник графика" @change="chooseSource"><option v-for="item in sources" :key="item.key" :value="item.key" :disabled="!item.available">{{ item.label }}{{ item.available ? '' : ' · скоро' }}</option></select><Button class="chart-ai" :disabled="vm.loading || !vm.days.length || !vm.selected.length || vm.averagesLoading || copying" @click="copyPrompt">AI</Button></div>
      <div class="chart-controls" role="group" aria-label="Линии графика"><button v-for="line in chartLines" :key="line.key" type="button" class="chart-chip" :style="{ '--chip-color': `var(--${line.tone})` }" :aria-pressed="vm.selected.includes(line.key)" @click="vm.toggle(line.key)">{{ line.label }}</button></div>
      <label class="chart-period">Период<select v-model="vm.period" class="input" aria-label="Период графиков"><option value="7">7 дней</option><option value="30">30 дней</option><option value="90">90 дней</option><option value="all">Всё · до 400 дней</option></select></label>
      <p v-if="vm.from" class="muted chart-note">{{ vm.from }} — {{ today }}</p>
      <div class="chart-averages" :aria-busy="vm.averagesLoading"><span v-for="line in chartLines" :key="line.key" :style="{ '--mean-tone': `var(--${line.tone})` }">{{ line.label }}<strong>{{ vm.averagesLoading ? '…' : decimal(vm.averages?.[line.key] ?? null) }}</strong></span></div>
      <div class="chart-health-plot" :aria-busy="vm.loading"><p v-if="!today || vm.loading" class="chart-state muted" role="status">Загружаю показатели…</p><div v-else-if="vm.error" class="chart-state"><p class="error" role="alert">{{ vm.error }}</p><Button @click="vm.load">Повторить</Button></div><template v-else><LineChart title="Показатели самочувствия, от 0 до 10" :series="health" :labels="labels" :y-min="0" :y-max="10" :x-min="healthRange[0]" :x-max="healthRange[1]" @select="select" /><p v-if="!hasHealth" class="muted chart-note">{{ vm.selected.length ? 'За этот период пока нет показателей.' : 'Выберите хотя бы одну линию.' }}</p></template></div>
      <RangeSlider v-if="today" v-model="healthRange" label="Масштаб графика" :min="healthBounds[0]" :max="healthBounds[1]" :format-value="axisDate" />
      <ActionsRibbon :days="visibleDays" @select="select" />
      <p v-if="!vm.averagesLoading && !vm.averages" class="muted chart-note">{{ vm.averagesError || 'Средние за этот период пока недоступны.' }}</p>
    </Card>
    <Toast v-if="message" :message="message" @close="message = ''" />
</template>
