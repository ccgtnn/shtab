<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { TrackerCell, TrackerStats } from '@/api'
import { Card, Button, Sheet, draftsFor } from '@/shared'
import { useTrackerDashboard } from './useTrackerDashboard'
import { trackerGroups } from './trackerLabels'
import { percentLabel, streakText } from './trackerDashboardPresentation'
import { numberForm } from './forms'
import TrackerGrid from './components/TrackerGrid.vue'
import './trackerDashboard.css'
const vm = reactive(useTrackerDashboard())
const groups = computed(() => Object.entries(trackerGroups).map(([key, label]) => ({ key, label, items: vm.trackers.filter(t => t.group === key) })).filter(g => g.items.length))
const numeric = ref<{ tracker: TrackerStats; cell: TrackerCell } | null>(null), value = ref<string | number>(''), formError = ref('')
const draftKey = computed(() => numeric.value ? `tracker-value:${numeric.value.cell.date}:${numeric.value.tracker.id}` : '')
const unit = computed(() => vm.metadata.find(t => t.id === numeric.value?.tracker.id)?.unit ?? '')
function select(tracker: TrackerStats, cell: TrackerCell) {
  if (vm.busy || cell.date > vm.today || !cell.due || vm.locked(tracker.id, cell.date)) return
  if (tracker.kind === 'check') { void vm.write(tracker, cell, cell.state !== 'done'); return }
  numeric.value = { tracker, cell }
  const draft = draftsFor(vm.userId).read(draftKey.value, (v): v is { value: string | number } => !!v && typeof v === 'object' && 'value' in v && (typeof v.value === 'string' || typeof v.value === 'number'))
  value.value = draft?.value ?? cell.number ?? ''; formError.value = ''
}
watch(value, () => { if (numeric.value && vm.userId) draftsFor(vm.userId).save(draftKey.value, { value: value.value }) })
async function save(clear = false) {
  const selected = numeric.value
  if (!selected || vm.busy) return
  const parsed = numberForm.safeParse({ value: value.value })
  if (!clear && (String(value.value).trim() === '' || !parsed.success || (selected.tracker.kind === 'scale' && (parsed.data.value < 1 || parsed.data.value > 10)))) { formError.value = 'Введите корректное значение'; return }
  const key = draftKey.value
  if (await vm.write(selected.tracker, selected.cell, clear ? null : parsed.success ? parsed.data.value : null)) { draftsFor(vm.userId).remove(key); numeric.value = null }
}
</script>
<template>
  <div class="tracker-page tracker-dashboard">
    <header class="panel-heading"><h1>Трекеры</h1><RouterLink to="/more/trackers">Настроить</RouterLink></header>
    <Card class="discipline-card"><div class="panel-heading"><h2>Дисциплина</h2><div class="discipline-period" role="group" aria-label="Период дисциплины"><button v-for="days in [7,30] as const" :key="days" type="button" :aria-pressed="vm.period === days" :disabled="vm.busy" @click="vm.period = days">{{ days }} дней</button></div></div><p v-if="vm.loading && !vm.discipline" class="muted discipline-placeholder">Загружаю…</p><template v-else-if="vm.discipline?.score != null"><strong class="discipline-score">{{ vm.discipline.score }}</strong><p class="muted discipline-ratios">полезные {{ percentLabel(vm.discipline.helpfulRatio) }}, вредные {{ percentLabel(vm.discipline.harmfulRatio) }}</p></template><p v-else-if="!vm.discipline && vm.error" class="muted discipline-placeholder">Данные пока недоступны</p><p v-else class="muted discipline-placeholder">Добавьте полезные трекеры</p></Card>
    <p v-if="vm.error" class="error" role="alert">{{ vm.error }} <button type="button" class="text-button" @click="vm.reconnect">Повторить</button></p>
    <p v-if="vm.pending" class="offline-notice" role="status">Отметки на устройстве, отправлю при восстановлении связи.</p>
    <p class="muted tracker-dashboard-status" role="status">{{ vm.loading ? 'Загружаю статистику и сетки…' : 'Последние 12 недель · нажмите на клетку, чтобы изменить отметку' }}</p>
    <Card v-if="!vm.loading && !groups.length"><p class="muted">Пока трекеров нет. Добавьте их в настройках.</p></Card>
    <section v-for="group in groups" :key="group.key" class="tracker-dashboard-group"><h2>{{ group.label }}</h2><Card v-for="tracker in group.items" :key="tracker.id" class="tracker-stat-card"><div class="tracker-card-heading"><h3>{{ tracker.name }}</h3><span class="tracker-impact">{{ tracker.impact > 0 ? '+' : tracker.impact < 0 ? '−' : '' }}{{ Math.abs(tracker.impact) }}</span></div><div v-if="tracker.impact !== 0" class="tracker-series"><strong>{{ streakText(tracker) }}</strong><small class="muted">Лучшая: {{ tracker.bestStreak ?? 0 }} · за {{ vm.period }} дней</small></div><TrackerGrid v-if="vm.range" :tracker="tracker" :cells="vm.grids.get(tracker.id) ?? []" :from="vm.range.from" :today="vm.today" :busy="vm.busy" :locked-today="vm.locked(tracker.id, vm.today)" :loading="!vm.grids.has(tracker.id) && !vm.gridErrors.has(tracker.id)" @select="select(tracker, $event)" /><p v-if="vm.gridErrors.has(tracker.id)" class="error tracker-grid-error">Не удалось загрузить сетку. <button type="button" class="text-button" @click="vm.loadGrid(tracker.id)">Повторить</button></p><p class="tracker-card-counts muted">{{ tracker.doneDays }} выполнено · {{ tracker.missedDays }} пропусков · {{ tracker.unmarkedDays }} не отмечено</p></Card></section>
    <Sheet :open="!!numeric" :title="numeric ? `${numeric.tracker.name} · ${numeric.cell.date}` : 'Значение'" @close="numeric = null"><form class="stack" @submit.prevent="save()"><label class="field">Значение {{ unit }}<input v-model="value" type="number" class="input" step="0.01" inputmode="decimal" :disabled="vm.busy" required /></label><p v-if="numeric?.cell.note" class="tracker-cell-note">{{ numeric.cell.note }}</p><p v-if="formError || vm.error" class="error" role="alert">{{ formError || vm.error }}</p><Button type="submit" :disabled="vm.busy">Сохранить</Button><button v-if="numeric?.cell.number != null" type="button" class="text-button" :disabled="vm.busy" @click="save(true)">Снять отметку</button></form></Sheet>
  </div>
</template>
