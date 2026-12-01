<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Button, Sheet, clock, decimal, duration } from '@/shared'
import type { OverviewDay, TodaySnapshot, Tracker } from '@/api'
import { dateTitle } from './presentation'
defineProps<{ date: string | null; snapshot: TodaySnapshot | null; overview: OverviewDay | null; loading: boolean; error: string }>()
const emit = defineEmits<{ close: []; retry: [] }>()
const ratings = [
  { key: 'mood', label: 'Настроение', tone: 'yellow' }, { key: 'energy', label: 'Энергия', tone: 'red' },
  { key: 'wellbeing', label: 'Самочувствие', tone: 'green' }, { key: 'efficiency', label: 'Эффективность', tone: 'purple' },
] as const
function trackerValue(tracker: Tracker) {
  if (tracker.kind === 'check') return tracker.bool ? 'Да' : 'Нет'
  const number = tracker.number == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(tracker.number)
  return `${number}${tracker.unit ? ` ${tracker.unit}` : ''}`
}
</script>
<template>
  <Sheet class="overview-day-sheet" :open="date !== null" :title="date ? dateTitle(date) : 'День'" @close="emit('close')">
    <div class="overview-detail" :aria-busy="loading">
      <div v-if="loading" class="overview-detail-placeholder" role="status">Загружаю день…</div>
      <div v-else-if="error" class="overview-detail-placeholder"><p class="error" role="alert">{{ error }}</p><Button @click="emit('retry')">Повторить</Button></div>
      <template v-else-if="snapshot">
        <section class="overview-detail-section">
          <div class="overview-section-title"><h3>Сон</h3><span v-if="overview?.sleepScore != null" class="overview-sleep-score">{{ decimal(overview.sleepScore) }} / 10</span></div>
          <p v-if="snapshot.sleep" class="overview-sleep-times">{{ overview?.bedLocal?.slice(0, 5) ?? clock(snapshot.sleep.bedMinute) }} <span class="muted">→</span> {{ overview?.wakeLocal?.slice(0, 5) ?? clock(snapshot.sleep.wakeMinute) }} <small class="muted">· {{ duration(overview?.sleepMinutes ?? snapshot.sleep.duration) }}</small></p>
          <p v-else class="muted">Сон не записан</p>
        </section>
        <section class="overview-detail-section">
          <h3>Оценки</h3>
          <div v-for="rating in ratings" :key="rating.key" class="overview-rating">
            <span>{{ rating.label }}</span><strong>{{ snapshot.day?.[rating.key] ?? '—' }}</strong>
            <div class="overview-rating-track" role="meter" :aria-label="rating.label" :aria-valuenow="snapshot.day?.[rating.key] ?? undefined" aria-valuemin="1" aria-valuemax="10" :aria-valuetext="snapshot.day?.[rating.key] == null ? 'Нет данных' : String(snapshot.day[rating.key])"><i :style="{ width: `${(snapshot.day?.[rating.key] ?? 0) * 10}%`, background: `var(--${rating.tone})` }" /></div>
          </div>
        </section>
        <section class="overview-detail-section" data-test="day-notes"><h3>Заметки дня</h3><p v-if="snapshot.day?.notes?.trim()" class="overview-note">{{ snapshot.day.notes }}</p><p v-else class="muted">Нет заметок</p></section>
        <section class="overview-detail-section" data-test="wellbeing-note"><h3>Комментарий самочувствия</h3><p v-if="snapshot.day?.note?.trim()" class="overview-note">{{ snapshot.day.note }}</p><p v-else class="muted">Нет комментария</p></section>
        <section class="overview-detail-section"><h3>Отметки трекеров</h3>
          <p v-if="!snapshot.trackers.some(t => t.marked)" class="muted">Нет отметок</p>
          <ul v-else class="overview-record-list"><li v-for="tracker in snapshot.trackers.filter(t => t.marked)" :key="tracker.id"><div class="overview-record-heading"><span>{{ tracker.name }}</span><strong>{{ trackerValue(tracker) }}</strong></div><small class="muted">{{ tracker.impact > 0 ? 'Полезный' : tracker.impact < 0 ? 'Вредный' : 'Нейтральный' }}</small><p v-if="tracker.note" class="overview-note">{{ tracker.note }}</p></li></ul>
        </section>
        <section class="overview-detail-section"><h3>Действия</h3><p v-if="!snapshot.actions.length" class="muted">Действий нет</p><ul v-else class="overview-record-list"><li v-for="action in snapshot.actions" :key="action.id"><div class="overview-record-heading"><time>{{ action.time.slice(0, 5) }}</time><small :class="action.kind === 'good' ? 'overview-good' : 'overview-bad'">{{ action.kind === 'good' ? 'Польза' : 'Вред' }}</small></div><p class="overview-note">{{ action.text }}</p></li></ul></section>
      </template>
      <RouterLink v-if="date" :to="{ path: '/today', query: { date } }" class="overview-open-day" @click="emit('close')">Открыть день <span aria-hidden="true">→</span></RouterLink>
    </div>
  </Sheet>
</template>
