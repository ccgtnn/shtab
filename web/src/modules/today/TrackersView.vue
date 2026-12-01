<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { Tracker } from '@/api'
import { Card, Button, Sheet, draftsFor } from '@/shared'
import DateSelector from './components/DateSelector.vue'
import { useToday } from './useToday'
import { trackerGroups } from './trackerLabels'
import { decimal, pillUnlockTime } from './presentation'
import { numberForm } from './forms'
const vm = reactive(useToday())
const groups = computed(() =>
  Object.entries(trackerGroups)
    .map(([key, label]) => ({
      key,
      label,
      items: vm.snapshot?.trackers.filter((t) => t.group === key) ?? [],
    }))
    .filter((g) => g.items.length),
)
const numeric = ref<Tracker | null>(null),
  value = ref<string | number>(''),
  error = ref(''),
  busy = ref(false),
  draftKey = ref('')
const checked = (t: Tracker) => vm.entryOverrides.get(t.id)?.bool ?? t.bool ?? false
const numberValue = (t: Tracker) => vm.entryOverrides.get(t.id)?.number ?? t.number
const locked = (t: Tracker) => t.group === 'pills' && !t.available
function openNumber(tracker: Tracker) {
  draftKey.value = `tracker-value:${vm.selectedDate}:${tracker.id}`
  const draft = draftsFor(vm.userId).read(
    draftKey.value,
    (v): v is { value: string | number } =>
      !!v &&
      typeof v === 'object' &&
      'value' in v &&
      (typeof v.value === 'string' || typeof v.value === 'number'),
  )
  value.value = draft?.value ?? numberValue(tracker) ?? ''
  numeric.value = tracker
  error.value = ''
}
watch(value, () => {
  if (numeric.value && vm.userId) draftsFor(vm.userId).save(draftKey.value, { value: value.value })
})
watch(
  () => vm.selectedDate,
  () => {
    numeric.value = null
  },
)
async function saveNumber() {
  const tracker = numeric.value
  if (!tracker) return
  const parsed = numberForm.safeParse({ value: value.value })
  if (
    String(value.value).trim() === '' ||
    !parsed.success ||
    (tracker.kind === 'scale' && (parsed.data.value < 1 || parsed.data.value > 10))
  ) {
    error.value = 'Введите корректное значение'
    return
  }
  busy.value = true
  try {
    await vm.setEntry(tracker.id, parsed.data.value)
    if (!vm.error && !vm.pending) {
      draftsFor(vm.userId).remove(draftKey.value)
      numeric.value = null
    }
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="tracker-page">
    <header class="panel-heading">
      <h1>Трекеры</h1>
      <RouterLink to="/more/trackers">Настроить</RouterLink>
    </header>
    <DateSelector
      :date="vm.selectedDate"
      :today="vm.snapshot?.today ?? ''"
      :loading="vm.loading"
      @select="vm.selectDate"
    />
    <p v-if="vm.error" class="error" role="alert">
      {{ vm.error }} <button class="text-button" type="button" @click="vm.retry">Повторить</button>
    </p>
    <p v-if="vm.pending" class="offline-notice" role="status">
      Отметки на устройстве, отправлю при восстановлении связи.
    </p>
    <p v-if="vm.loading" class="muted">Загружаю…</p>
    <Card v-else-if="!groups.length"
      ><p class="muted">На этот день трекеры не запланированы.</p></Card
    >
    <Card v-for="group in groups" :key="group.key" :title="group.label" class="tracker-mark-group">
      <div
        v-for="tracker in group.items"
        :key="tracker.id"
        class="tracker-mark-row"
        :class="{ unavailable: locked(tracker) }"
      >
        <span
          ><strong>{{ tracker.name }}</strong
          ><small class="muted"
            >Влияние {{ tracker.impact > 0 ? '+' : '' }}{{ tracker.impact
            }}<template v-if="locked(tracker)">
              · откроется в {{ pillUnlockTime(tracker.time) }}</template
            ></small
          ></span
        >
        <input
          v-if="tracker.kind === 'check'"
          type="checkbox"
          role="switch"
          :aria-label="tracker.name"
          :checked="checked(tracker)"
          :disabled="locked(tracker)"
          @change="vm.setEntry(tracker.id, ($event.target as HTMLInputElement).checked)"
        />
        <button
          v-else
          type="button"
          class="text-button"
          :disabled="locked(tracker)"
          :aria-label="`Значение: ${tracker.name}`"
          @click="openNumber(tracker)"
        >
          {{ numberValue(tracker) == null ? 'Отметить' : decimal(numberValue(tracker)) }}
          {{ tracker.unit }}
        </button>
      </div>
    </Card>
    <Sheet :open="!!numeric" :title="numeric?.name ?? 'Значение'" @close="numeric = null">
      <form class="stack" @submit.prevent="saveNumber">
        <label class="field"
          >Значение {{ numeric?.unit
          }}<input
            v-model="value"
            type="number"
            class="input"
            step="0.01"
            inputmode="decimal"
            :disabled="busy"
            required
        /></label>
        <p v-if="error || vm.error" class="error" role="alert">{{ error || vm.error }}</p>
        <Button type="submit" :disabled="busy">Сохранить</Button>
      </form>
    </Sheet>
  </div>
</template>
