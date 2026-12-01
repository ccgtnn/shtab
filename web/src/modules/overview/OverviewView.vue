<script setup lang="ts">
import { computed, reactive } from 'vue'
import { Card, decimal, BlockBoundary } from '@/shared'
import { useOverview } from './useOverview'
import { calendarCells, dateTitle, dayColor, metrics, monthTitle } from './presentation'
import DayDetail from './DayDetail.vue'
import OverviewCharts from './OverviewCharts.vue'
import OverviewHealthChart from './OverviewHealthChart.vue'
import OverviewSleep from './OverviewSleep.vue'
import OverviewWeight from './OverviewWeight.vue'
import './overview.css'
const vm = reactive(useOverview())
const cells = computed(() => vm.month ? calendarCells(vm.month) : Array<null>(42).fill(null))
const label = computed(() => metrics.find(item => item.key === vm.metric)?.label ?? '')
function cellLabel(date: string) {
  const day = vm.byDate.get(date)
  return `${dateTitle(date)} · ${label.value}: ${decimal(day?.[vm.metric] ?? null)}${day?.hasNotes ? ' · есть заметки' : ''}${date === vm.today ? ' · сегодня' : ''}`
}
</script>
<template>
  <div class="overview-page stack">
    <header class="overview-heading"><h1>Обзор</h1><span class="muted">Ритм по дням</span></header>
    <BlockBoundary label="Календарь"><Card class="overview-calendar-card">
      <div class="overview-month-heading"><button type="button" aria-label="Предыдущий месяц" :disabled="!vm.month" @click="vm.navigate(-1)">‹</button><h2>{{ vm.month ? monthTitle(vm.month) : 'Загружаю месяц…' }}</h2><button type="button" aria-label="Следующий месяц" :disabled="!vm.month" @click="vm.navigate(1)">›</button></div>
      <div class="overview-metrics" role="group" aria-label="Показатель календаря"><button v-for="item in metrics" :key="item.key" type="button" :aria-pressed="vm.metric === item.key" @click="vm.metric = item.key">{{ item.label }}</button></div>
      <div class="overview-calendar-status" aria-live="polite"><span v-if="vm.loading">Загружаю дни…</span><span v-else-if="vm.error" class="error">{{ vm.error }} <button type="button" @click="vm.loadMonth">Повторить</button></span><span v-else>Нажмите на день, чтобы посмотреть записи</span></div>
      <div class="overview-weekdays" aria-hidden="true"><span v-for="weekday in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']" :key="weekday">{{ weekday }}</span></div>
      <div class="overview-calendar" :aria-busy="vm.loading" :aria-label="vm.month ? monthTitle(vm.month) : 'Календарь'">
        <template v-for="(date, index) in cells" :key="date ?? `blank-${index}`">
          <button v-if="date" type="button" class="overview-day" :class="{ 'is-today': date === vm.today, 'is-future': date > vm.today, 'is-loading': vm.loading }" :style="{ background: date > vm.today || vm.loading ? undefined : dayColor(vm.byDate.get(date)?.[vm.metric] ?? null, vm.metric) }" :disabled="vm.loading || !!vm.error || date > vm.today" :aria-label="cellLabel(date)" :aria-current="date === vm.today ? 'date' : undefined" :data-date="date" @click="vm.openDay(date)"><span>{{ Number(date.slice(-2)) }}</span><i v-if="!vm.loading && vm.byDate.get(date)?.hasNotes" class="overview-note-dot" aria-hidden="true" /></button>
          <span v-else class="overview-day-blank" aria-hidden="true" />
        </template>
      </div>
      <div class="overview-legend"><span>{{ vm.metric === 'sleepScore' ? '0' : '1' }}</span><i /><span>10</span><span class="overview-legend-empty"><b /> Нет данных</span></div>
      <p class="overview-empty muted"><template v-if="!vm.loading && !vm.error && !vm.days.some(day => day[vm.metric] != null)">За этот месяц пока нет данных по показателю «{{ label }}».</template></p>
    </Card></BlockBoundary>
    <BlockBoundary label="Графики">
      <OverviewCharts :today="vm.today" @select="vm.openDay($event.date, $event)">
        <template #chart="{ model, select }"><BlockBoundary label="График"><OverviewHealthChart :today="vm.today" :model="model" @select="select" /></BlockBoundary></template>
        <template #sleep="{ model }"><BlockBoundary label="Сон"><OverviewSleep :today="vm.today" :model="model" @select="vm.openDay($event.date, $event)" /></BlockBoundary></template>
        <template #weight="{ model, select }"><BlockBoundary label="Вес"><OverviewWeight :today="vm.today" :model="model" @select="select" /></BlockBoundary></template>
      </OverviewCharts>
    </BlockBoundary>
    <DayDetail :date="vm.selected" :snapshot="vm.detail" :overview="vm.selectedOverview" :loading="vm.detailLoading" :error="vm.detailError" @close="vm.closeDay" @retry="vm.selected && vm.openDay(vm.selected)" />
  </div>
</template>
