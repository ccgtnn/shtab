<script setup lang="ts">
import { ref } from 'vue'
import { Card, ScaleSlider, TimeSlider, Button, SleepBar } from '@/shared'
import type { Comparison, ComparePeriod, TodaySnapshot } from '@/api'
import { clock, decimal } from '../presentation'
import { hasSavedRatings } from '../useHealthDraft'
const props = defineProps<{
  snapshot: TodaySnapshot
  comparison: Comparison | null
  period: ComparePeriod
  expanded: boolean
  dirty?: boolean
  saving?: boolean
  health: {
    bedMinute: number
    wakeMinute: number
    mood: number
    energy: number
    wellbeing: number
    efficiency: number
    note: string
  }
}>()
const emit = defineEmits<{
  period: [value: ComparePeriod]
  expanded: [value: boolean]
  sleep: []
  rating: [field: 'mood' | 'energy' | 'wellbeing' | 'efficiency']
  save: []
  cancel: []
  wellbeing: []
  health: [value: typeof props.health]
}>()
const tip = ref('')
const rows = [
  { key: 'mood', label: 'Настроение', tone: 'yellow' },
  { key: 'energy', label: 'Энергия', tone: 'red' },
  { key: 'wellbeing', label: 'Самочувствие', tone: 'green' },
  { key: 'efficiency', label: 'Эффективность', tone: 'purple' },
] as const
function slider(which: 'bedMinute' | 'wakeMinute', value: number) {
  emit('health', { ...props.health, [which]: value })
  emit('sleep')
}
function rating(which: 'mood' | 'energy' | 'wellbeing' | 'efficiency', value: number) {
  emit('health', { ...props.health, [which]: value })
  emit('rating', which)
}
function showTip(key: (typeof rows)[number]['key'], label: string) {
  tip.value = `${label} ${props.snapshot.day?.[key] ?? '—'} · среднее ${decimal(props.comparison?.[key] ?? null)}`
}
</script>
<template>
  <Card class="health-panel"
    ><div class="panel-heading">
      <h2>Сон и самочувствие</h2>
      <label class="compare"
        ><span class="sr-only">Период сравнения</span
        ><select
          :value="period"
          @change="emit('period', ($event.target as HTMLSelectElement).value as ComparePeriod)"
        >
          <option value="day">сравнить: день</option>
          <option value="week">сравнить: неделя</option>
          <option value="month">сравнить: месяц</option>
          <option value="all">сравнить: всё время</option>
        </select></label
      >
    </div>
    <div v-if="expanded" class="health-form stack">
      <TimeSlider v-for="item in [{ key: 'bedMinute', saved: snapshot.sleep?.bedMinute, label: 'Лёг' }, { key: 'wakeMinute', saved: snapshot.sleep?.wakeMinute, label: 'Встал' }] as const" :key="item.key" class="sleep-input" :label="item.label" :model-value="health[item.key]" :original-value="item.saved" :min="1260" :max="2160" bounds @update:model-value="slider(item.key, $event)" />
      <template v-if="snapshot.ratingsAvailable"
        ><div v-for="row in rows" :key="row.key" class="rating-input">
          <ScaleSlider
            :model-value="health[row.key]"
            :original-value="snapshot.day?.[row.key]"
            :label="row.label"
            :tone="row.tone"
            @update:model-value="rating(row.key, $event)"
          /><button
            v-if="row.key === 'wellbeing'"
            type="button"
            class="text-button wellbeing-link"
            @click="emit('wellbeing')"
          >
            Комментарий и симптомы…
          </button>
        </div></template
      >
      <p v-else class="muted availability">Оценки откроются в 19:00</p>
    </div>
    <div v-else class="health-summary">
      <div class="sleep-summary-button">
        <SleepBar :segments="snapshot.sleep?.segments ?? []" />
      </div>
      <p class="sleep-caption">
        <template v-if="snapshot.sleep"
          >лёг {{ clock(snapshot.sleep.bedMinute) }} · встал {{ clock(snapshot.sleep.wakeMinute)
          }}<template v-if="snapshot.sleep.duration != null">
            · {{ Math.floor(snapshot.sleep.duration / 60) }} ч
            {{ Math.round(snapshot.sleep.duration % 60) }} мин</template
          ></template
        ><template v-else>Сон ещё не записан</template
        ><span class="muted">
          · ср. отбой {{ comparison?.bedtime == null ? '—' : clock(comparison.bedtime) }}</span
        >
      </p>
      <template v-if="snapshot.ratingsAvailable || hasSavedRatings(snapshot)">
        <div v-for="row in rows" :key="row.key" class="rating-row">
          <button
            type="button"
            class="rating-bar-button"
            :aria-label="row.label"
            @click="showTip(row.key, row.label)"
          >
            <span class="rating-track"
              ><i
                :style="{
                  width: `${(snapshot.day?.[row.key] ?? 0) * 10}%`,
                  background: `var(--${row.tone})`,
                }" /><b
                v-if="comparison?.[row.key] != null"
                :style="{ left: `${comparison[row.key]! * 10}%` }"
            /></span></button
          ><span v-if="row.key === 'wellbeing'" class="symptom-icons"
            ><span
              v-for="tracker in snapshot.trackers.filter((t) => t.group === 'symptoms' && t.bool)"
              :key="tracker.id"
              :title="tracker.name"
              :aria-label="tracker.name"
            >
              {{ tracker.name.charAt(0).toUpperCase() }}
            </span></span
          ><span class="rating-value">{{ snapshot.day?.[row.key] ?? '—' }}</span>
        </div>
        <p v-if="tip" class="bar-tip" role="status">{{ tip }}</p>
      </template>
      <p v-else class="muted availability">Оценки откроются в 19:00</p>
      <div class="health-footer">
        <button type="button" class="text-button" @click="emit('expanded', true)">Изменить</button>
      </div>
    </div>
    <div v-if="expanded || dirty" class="health-save">
      <p v-if="dirty" class="health-draft-note">Есть несохранённые изменения</p>
      <Button
        class="health-save-button"
        :class="{ dirty }"
        :disabled="saving"
        @click="emit('save')"
        >{{ saving ? 'Сохраняю…' : 'Сохранить' }}</Button
      >
      <Button v-if="expanded" :disabled="saving" @click="emit('cancel')">Отмена</Button>
    </div>
  </Card>
</template>
