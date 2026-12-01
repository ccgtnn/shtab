<script setup lang="ts">
import { computed, reactive, ref, toRef } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Card, LineChart, Toast } from '@/shared'
import type { OverviewDay } from '@/api'
import { useOverviewCharts } from './useOverviewCharts'
import { buildAnalysisPrompt, chartLines, healthSeries, plotLabels, weightSeries, trendLabel } from './chartPresentation'
import { dateTitle, decimal } from './presentation'
import ActionsRibbon from './ActionsRibbon.vue'
import SleepRibbon from './SleepRibbon.vue'
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ select: [day: OverviewDay] }>()
const vm = reactive(useOverviewCharts(toRef(props, 'today')))
const message = ref(''), copying = ref(false), showValues = ref(false)
const health = computed(() => healthSeries(vm.days, vm.selected)), labels = computed(() => plotLabels(vm.days))
const weightPlot = computed(() => vm.weight ? weightSeries(vm.weight, vm.from, props.today) : { series: [], labels: [] })
const hasHealth = computed(() => health.value.some(series => series.points.some(point => point.y != null)))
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
    <Card><div class="chart-heading"><h2>График</h2><Button :disabled="vm.loading || !vm.days.length || !vm.selected.length || vm.averagesLoading || copying" @click="copyPrompt">AI</Button></div>
      <div class="chart-sources" role="group" aria-label="Источник графика"><button type="button" aria-pressed="true">Самочувствие</button><button v-for="source in ['Трекеры', 'Финансы', 'Тренировки']" :key="source" type="button" disabled>{{ source }} <small>скоро</small></button></div>
      <div class="chart-controls" role="group" aria-label="Линии графика"><button v-for="line in chartLines" :key="line.key" type="button" class="chart-chip" :style="{ '--chip-color': `var(--${line.tone})` }" :aria-pressed="vm.selected.includes(line.key)" @click="vm.toggle(line.key)">{{ line.label }}</button></div>
      <label class="chart-period">Период<select v-model="vm.period" class="input" aria-label="Период графиков"><option value="7">7 дней</option><option value="30">30 дней</option><option value="90">90 дней</option><option value="all">Всё · до 400 дней</option></select></label>
      <p v-if="vm.from" class="muted chart-note">{{ vm.from }} — {{ today }}</p>
      <div class="chart-averages" :aria-busy="vm.averagesLoading"><span v-for="line in chartLines" :key="line.key" :style="{ '--mean-tone': `var(--${line.tone})` }">{{ line.label }}<strong>{{ vm.averagesLoading ? '…' : decimal(vm.averages?.[line.key] ?? null) }}</strong></span></div>
      <div class="chart-health-plot" :aria-busy="vm.loading"><p v-if="vm.loading" class="chart-state muted" role="status">Загружаю показатели…</p><div v-else-if="vm.error" class="chart-state"><p class="error" role="alert">{{ vm.error }}</p><Button @click="vm.load">Повторить</Button></div><template v-else><LineChart title="Показатели самочувствия, от 0 до 10" :series="health" :labels="labels" :y-min="0" :y-max="10" @select="select" /><p v-if="!hasHealth" class="muted chart-note">{{ vm.selected.length ? 'За этот период пока нет показателей.' : 'Выберите хотя бы одну линию.' }}</p></template></div>
      <ActionsRibbon :days="vm.days" @select="select" />
      <p v-if="!vm.averagesLoading && !vm.averages" class="muted chart-note">{{ vm.averagesError || 'Средние за этот период пока недоступны.' }}</p>
    </Card>
    <Card><h2>Сон</h2><p v-if="vm.loading" class="muted chart-state">Загружаю сон…</p><SleepRibbon v-else :days="vm.visibleSleep" :records="vm.sleepRecords" :errors="vm.sleepErrors" :averages="vm.averages" :averages-loading="vm.averagesLoading" :more="vm.visibleSleep.length < vm.sleepDays.length" @select="emit('select', $event)" @more="vm.sleepCount += 14" @retry="vm.loadSleep" /></Card>
    <Card><div class="chart-heading"><h2>Вес</h2><span v-if="vm.weight" class="muted">Цель {{ decimal(vm.weight.target) }} кг</span></div><p v-if="vm.loading" class="chart-state muted">Загружаю вес…</p><div v-else-if="vm.weightError" class="chart-state"><p class="error">{{ vm.weightError }}</p><Button @click="vm.load">Повторить</Button></div><template v-else-if="weightPlot.series.length"><LineChart title="Вес, цель и прогноз" :series="weightPlot.series" :labels="weightPlot.labels" :values="showValues" @select="select" /><div class="weight-summary"><span>Тренд {{ trendLabel(vm.weight?.trendKgPerWeek ?? null) }}</span><span v-if="vm.weight?.forecastDate">Прогноз цели: {{ dateTitle(vm.weight.forecastDate) }}</span><span v-else class="muted">Прогноз пока недоступен</span></div><label class="weight-values"><input v-model="showValues" type="checkbox" /> Показывать значения на точках</label></template><div v-else class="weight-empty"><p>Взвешиваний за этот период пока нет.</p><p v-if="!vm.weight?.trackerId" class="muted">В настройках трекеров создайте один активный трекер: тип «Число», группа «Тело», единица «кг». Он будет выбран автоматически.</p><RouterLink v-if="!vm.weight?.trackerId" to="/more/trackers">Настроить трекер веса</RouterLink></div></Card>
    <Toast v-if="message" :message="message" @close="message = ''" />
  </div>
</template>
