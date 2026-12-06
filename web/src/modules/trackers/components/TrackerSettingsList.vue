<script setup lang="ts">
import { computed } from 'vue'
import type { Tracker } from '@/api'
import { Card } from '@/shared'
import { trackerGroups } from '../trackerLabels'
const props=defineProps<{trackers:Tracker[];busy:boolean}>()
const emit=defineEmits<{edit:[tracker:Tracker];archive:[tracker:Tracker]}>()
const weekdays=['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const kinds = { check: 'Переключатель', number: 'Число', scale: 'Шкала' },
  groups = trackerGroups
const groupedTrackers = computed(() =>
  Object.entries(groups)
    .map(([key, label]) => ({
      key,
      label,
      items: props.trackers.filter((tracker) => tracker.group === key),
    }))
    .filter((group) => group.items.length),
)
</script>
<template>
    <Card v-if="!trackers.length"><p class="muted">Трекеров пока нет.</p></Card>
    <Card
      v-for="group in groupedTrackers"
      :key="group.key"
      :title="group.label"
      class="tracker-group"
    >
      <div v-for="tracker in group.items" :key="tracker.id" class="tracker-settings-row">
        <button type="button" class="tracker-edit" @click="emit('edit',tracker)">
          <strong>{{ tracker.name }}</strong
          ><span class="muted"
            >{{ groups[tracker.group] }} · {{ kinds[tracker.kind] }} · влияние
            {{ tracker.impact > 0 ? '+' : '' }}{{ tracker.impact
            }}<template v-if="tracker.time"> · {{ tracker.time.slice(0, 5) }}</template></span
          ><span class="muted">{{
            tracker.scheduleType === 'daily'
              ? 'Каждый день'
              : tracker.scheduleType === 'interval'
                ? `Интервал: ${tracker.intervalDays} дн.`
                : tracker.scheduleType === 'after_done'
                  ? `После выполнения: ${tracker.intervalDays} дн.`
                  : tracker.scheduleDays.map((d) => weekdays[d - 1]).join(', ')
          }}</span></button
        ><button
          class="text-button"
          type="button"
          :disabled="busy"
          :aria-label="`В архив: ${tracker.name}`"
          @click="emit('archive',tracker)"
        >
          В архив
        </button>
      </div></Card
    >
</template>
