<script setup lang="ts">
import { duration, Card, ScaleSlider, TimeSlider, Button, SleepBar, clock, decimal,Sheet,DEFAULT_SLEEP_TARGETS } from '@/shared'
import { computed,ref } from 'vue'
import type { Comparison, ComparePeriod, TodaySnapshot } from '@/api'
import SleepCharts from './SleepCharts.vue'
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
const tip = ref(''),scoreTip=ref(false),chart=ref<'bed'|'wake'|null>(null)
const wakeGoal=computed(()=>props.snapshot.settings.targetWake??DEFAULT_SLEEP_TARGETS.wake)
const score=computed(()=>props.snapshot.sleep?.score??null)
const scoreTone=computed(()=>score.value!==null&&score.value>=8?'green':score.value!==null&&score.value>=5?'yellow':'red')
const scoreText=computed(()=>score.value===null?'':new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1}).format(score.value))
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
        <SleepBar :segments="snapshot.sleep?.segments ?? []" :target-bedtime="snapshot.settings.targetBedtime" :target-wake="wakeGoal" />
      </div>
      <p class="sleep-caption">
        <template v-if="snapshot.sleep"
          >лёг {{ clock(snapshot.sleep.bedMinute) }} · встал {{ clock(snapshot.sleep.wakeMinute)
          }}<template v-if="snapshot.sleep.duration != null">
            · {{ duration(snapshot.sleep.duration) }}</template
          ></template
        ><template v-else>Сон ещё не записан</template
        ><span class="muted">
          · ср. отбой {{ comparison?.bedtime == null ? '—' : clock(comparison.bedtime) }}</span
        >
      </p>
      <div class="sleep-score-row">
        <button v-if="score!==null" type="button" class="sleep-score" @click="scoreTip=true">
          <span>Оценка сна {{ scoreText }}</span>
          <span class="sleep-score-track" role="meter" aria-label="Оценка сна" aria-valuemin="0" aria-valuemax="10" :aria-valuenow="score"><i :style="{width:score*10+'%',background:`var(--${scoreTone})`}" /></span>
        </button>
        <button type="button" class="sleep-chart-icon" aria-label="График отбоя" @click="chart='bed'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z" /></svg></button>
        <button type="button" class="sleep-chart-icon" aria-label="График подъёма" @click="chart='wake'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></svg></button>
      </div>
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
  <Sheet v-if="scoreTip" :open="scoreTip" title="Оценка сна" @close="scoreTip=false"><p>До 5 баллов за отбой к {{ snapshot.settings.targetBedtime.slice(0,5) }} и до 5 за подъём к {{ wakeGoal.slice(0,5) }}. Каждые 30 минут опоздания минус балл. Если спал меньше 7 часов, минус балл за каждые недостающие 30 минут.</p></Sheet>
  <SleepCharts :open="chart!==null" :kind="chart??'bed'" :today="snapshot.today" :bedtime="snapshot.settings.targetBedtime" :wake="wakeGoal" @close="chart=null" />
</template>

<style scoped>
.sleep-score-row{display:flex;align-items:center;gap:8px;margin:8px 0}
.sleep-score{flex:1;min-width:0;min-height:44px;padding:4px 0;border:0;background:none;text-align:left;color:var(--text);font:inherit;font-size:var(--text-sm)}
.sleep-score-track{display:block;height:4px;margin-top:6px;background:var(--track);border-radius:4px;overflow:hidden}
.sleep-score-track i{display:block;height:100%}
.sleep-chart-icon{width:44px;height:44px;flex:none;border:1px solid var(--border);border-radius:var(--radius-sm);background:none;color:var(--blue);display:grid;place-items:center}
.sleep-chart-icon svg{width:24px;height:24px}
</style>
