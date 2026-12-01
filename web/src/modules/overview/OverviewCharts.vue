<script setup lang="ts">
import { computed, reactive, ref, toRef } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Card, LineChart, Toast, decimal, RangeSlider, type SliderRange } from '@/shared'
import type { OverviewDay } from '@/api'
import { useOverviewCharts } from './useOverviewCharts'
import { buildAnalysisPrompt, chartLines, healthSeries, plotLabels, weightSeries, trendLabel, weightWindow, dayX, axisDate } from './chartPresentation'
import { useChartWindow } from './useChartWindow'
import { dateTitle } from './presentation'
import ActionsRibbon from './ActionsRibbon.vue'
import SleepRibbon from './SleepRibbon.vue'
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ select: [day: OverviewDay] }>()
const vm = reactive(useOverviewCharts(toRef(props, 'today')))
const source = ref('health')
const sources = [{ key: 'health', label: 'Самочувствие', available: true }, { key: 'trackers', label: 'Трекеры', available: false }, { key: 'finance', label: 'Финансы', available: false }, { key: 'training', label: 'Тренировки', available: false }]
function chooseSource(event: Event) {
  const input = event.target as HTMLSelectElement
  source.value = sources.find(item => item.key === input.value && item.available)?.key ?? 'health'
  input.value = source.value
}
const message = ref(''), copying = ref(false), showValues = ref(false)
const health = computed(() => healthSeries(vm.days, vm.selected)), labels = computed(() => plotLabels(vm.days))
const healthBounds = computed<SliderRange>(() => [dayX(vm.from || props.today), dayX(props.today)])
const healthRange = useChartWindow(healthBounds)
const visibleDays = computed(() => vm.days.filter(day => dayX(day.date) >= healthRange.value[0] && dayX(day.date) <= healthRange.value[1]))
const weightDates = computed(() => weightWindow(vm.weight, props.today))
const weightBounds = computed(() => weightDates.value.bounds), weightInitial = computed(() => weightDates.value.initial)
const weightRange = useChartWindow(weightBounds, weightInitial)
const weightPlot = computed(() => vm.weight ? weightSeries(vm.weight, weightDates.value.from, weightDates.value.end) : { series: [], labels: [] })
const hasHealth = computed(() => health.value.some(series => series.points.some(point => point.y != null && point.x >= healthRange.value[0] && point.x <= healthRange.value[1])))
function select(date: string) { const day = vm.history.find(day => day.date === date); if (day) emit('select', day) }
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
  <div class="overview-charts stack">
    <Card><div class="chart-heading chart-main-heading"><h2>График</h2><select :value="source" class="input chart-source" aria-label="Источник графика" @change="chooseSource"><option v-for="item in sources" :key="item.key" :value="item.key" :disabled="!item.available">{{ item.label }}{{ item.available ? '' : ' · скоро' }}</option></select><Button class="chart-ai" :disabled="vm.loading || !vm.days.length || !vm.selected.length || vm.averagesLoading || copying" @click="copyPrompt">AI</Button></div>
      <div class="chart-controls" role="group" aria-label="Линии графика"><button v-for="line in chartLines" :key="line.key" type="button" class="chart-chip" :style="{ '--chip-color': `var(--${line.tone})` }" :aria-pressed="vm.selected.includes(line.key)" @click="vm.toggle(line.key)">{{ line.label }}</button></div>
      <label class="chart-period">Период<select v-model="vm.period" class="input" aria-label="Период графиков"><option value="7">7 дней</option><option value="30">30 дней</option><option value="90">90 дней</option><option value="all">Всё · до 400 дней</option></select></label>
      <p v-if="vm.from" class="muted chart-note">{{ vm.from }} — {{ today }}</p>
      <div class="chart-averages" :aria-busy="vm.averagesLoading"><span v-for="line in chartLines" :key="line.key" :style="{ '--mean-tone': `var(--${line.tone})` }">{{ line.label }}<strong>{{ vm.averagesLoading ? '…' : decimal(vm.averages?.[line.key] ?? null) }}</strong></span></div>
      <div class="chart-health-plot" :aria-busy="vm.loading"><p v-if="vm.loading" class="chart-state muted" role="status">Загружаю показатели…</p><div v-else-if="vm.error" class="chart-state"><p class="error" role="alert">{{ vm.error }}</p><Button @click="vm.load">Повторить</Button></div><template v-else><LineChart title="Показатели самочувствия, от 0 до 10" :series="health" :labels="labels" :y-min="0" :y-max="10" :x-min="healthRange[0]" :x-max="healthRange[1]" @select="select" /><p v-if="!hasHealth" class="muted chart-note">{{ vm.selected.length ? 'За этот период пока нет показателей.' : 'Выберите хотя бы одну линию.' }}</p></template></div>
      <RangeSlider v-model="healthRange" label="Масштаб графика" :min="healthBounds[0]" :max="healthBounds[1]" :format-value="axisDate" />
      <ActionsRibbon :days="visibleDays" @select="select" />
      <p v-if="!vm.averagesLoading && !vm.averages" class="muted chart-note">{{ vm.averagesError || 'Средние за этот период пока недоступны.' }}</p>
    </Card>
    <Card><h2>Сон</h2><p v-if="vm.loading" class="muted chart-state">Загружаю сон…</p><SleepRibbon v-else :days="vm.visibleSleep" :records="vm.sleepRecords" :errors="vm.sleepErrors" :averages="vm.averages" :averages-loading="vm.averagesLoading" :more="vm.visibleSleep.length < vm.sleepDays.length" @select="emit('select', $event)" @more="vm.sleepCount += 14" @retry="vm.loadSleep" /></Card>
    <Card><div class="chart-heading"><h2>Вес</h2><span v-if="vm.weight" class="muted">Цель {{ decimal(vm.weight.target) }} кг</span></div><p v-if="vm.loading" class="chart-state muted">Загружаю вес…</p><div v-else-if="vm.weightError" class="chart-state"><p class="error">{{ vm.weightError }}</p><Button @click="vm.load">Повторить</Button></div><template v-else-if="weightPlot.series.length"><LineChart title="Вес, цель и прогноз" :series="weightPlot.series" :labels="weightPlot.labels" :values="showValues" :x-min="weightRange[0]" :x-max="weightRange[1]" @select="select" /><RangeSlider v-model="weightRange" label="Масштаб веса" :min="weightBounds[0]" :max="weightBounds[1]" :format-value="axisDate" /><div class="weight-summary"><span>Тренд {{ trendLabel(vm.weight?.trendKgPerWeek ?? null) }}</span><span v-if="vm.weight?.forecastDate">Прогноз цели: {{ dateTitle(vm.weight.forecastDate) }}</span><span v-else class="muted">Прогноз пока недоступен</span></div><label class="weight-values"><input v-model="showValues" type="checkbox" /> Показывать значения на точках</label></template><div v-else class="weight-empty"><p>Взвешиваний пока нет.</p><p v-if="!vm.weight?.trackerId" class="muted">В настройках трекеров создайте один активный трекер: тип «Число», группа «Тело», единица «кг». Он будет выбран автоматически.</p><RouterLink v-if="!vm.weight?.trackerId" to="/more/trackers">Настроить трекер веса</RouterLink></div></Card>
    <Toast v-if="message" :message="message" @close="message = ''" />
  </div>
</template>
