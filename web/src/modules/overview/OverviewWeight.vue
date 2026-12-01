<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Card, LineChart, RangeSlider, decimal } from '@/shared'
import type { OverviewChartsModel } from './chartModels'
import { weightWindow, weightSeries, trendLabel, axisDate } from './chartPresentation'
import { useChartWindow } from './useChartWindow'
import { dateTitle } from './presentation'
const props = defineProps<{ today: string; model: OverviewChartsModel }>()
const emit = defineEmits<{ select: [date: string] }>()
const vm = props.model
const showValues = ref(false)
function select(date: string) { emit('select', date) }
const weightDates = computed(() => weightWindow(vm.weight, props.today))
const weightBounds = computed(() => weightDates.value.bounds), weightInitial = computed(() => weightDates.value.initial)
const weightRange = useChartWindow(weightBounds, weightInitial)
const weightPlot = computed(() => vm.weight ? weightSeries(vm.weight, weightDates.value.from, weightDates.value.end) : { series: [], labels: [] })
</script>
<template>
    <Card><div class="chart-heading"><h2>Вес</h2><span v-if="vm.weight" class="muted">Цель {{ decimal(vm.weight.target) }} кг</span></div><p v-if="!today || vm.loading" class="chart-state muted">Загружаю вес…</p><div v-else-if="vm.weightError" class="chart-state"><p class="error">{{ vm.weightError }}</p><Button @click="vm.load">Повторить</Button></div><template v-else-if="weightPlot.series.length"><LineChart title="Вес, цель и прогноз" :series="weightPlot.series" :labels="weightPlot.labels" :values="showValues" :x-min="weightRange[0]" :x-max="weightRange[1]" @select="select" /><RangeSlider v-model="weightRange" label="Масштаб веса" :min="weightBounds[0]" :max="weightBounds[1]" :format-value="axisDate" /><div class="weight-summary"><span>Тренд {{ trendLabel(vm.weight?.trendKgPerWeek ?? null) }}</span><span v-if="vm.weight?.forecastDate">Прогноз цели: {{ dateTitle(vm.weight.forecastDate) }}</span><span v-else class="muted">Прогноз пока недоступен</span></div><label class="weight-values"><input v-model="showValues" type="checkbox" /> Показывать значения на точках</label></template><div v-else class="weight-empty"><p>Взвешиваний пока нет.</p><p v-if="!vm.weight?.trackerId" class="muted">В настройках трекеров создайте один активный трекер: тип «Число», группа «Тело», единица «кг». Он будет выбран автоматически.</p><RouterLink v-if="!vm.weight?.trackerId" to="/more/trackers">Настроить трекер веса</RouterLink></div></Card>
</template>
