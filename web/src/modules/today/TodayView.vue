<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Card, Button, decimal } from '@/shared'
import type { Tracker } from '@/api'
import { useToday } from './useToday'
import { OperationSheet, useMoney } from '@/modules/money'
import DayRings from './components/DayRings.vue'
import ActiveTimer from './components/ActiveTimer.vue'
import DateSelector from './components/DateSelector.vue'
import HealthPanel from './components/HealthPanel.vue'
import TaskList from './components/TaskList.vue'
import ActionsPanel from './components/ActionsPanel.vue'
import TodaySheets from './components/TodaySheets.vue'
const props = defineProps<{ date?: string }>()
const vm = reactive(useToday(() => props.date))
const sheets = ref<InstanceType<typeof TodaySheets>>()
const money = reactive(useMoney(false)), expenseOpen = ref(false)
function openExpense() { expenseOpen.value = true; void money.refresh() }
const pills = computed(() => vm.snapshot?.trackers.filter((t) => t.group === 'pills') ?? []),
  trackers = computed(
    () =>
      vm.snapshot?.trackers.filter(
        (t) => t.impact > 0 && t.group !== 'pills' && t.group !== 'symptoms',
      ) ?? [],
  )
const saveLabel = computed(
  () =>
    ({
      pending: 'ожидает обновления',
      saving: 'сохраняю…',
      saved: 'сохранено',
      draft: 'черновик',
      offline: 'на устройстве',
      error: 'не сохранено',
    })[vm.status],
)
function checked(t: Tracker) {
  return vm.entryOverrides.get(t.id)?.bool ?? t.bool ?? false
}
function trackerNumber(t: Tracker) {
  return vm.entryOverrides.get(t.id)?.number ?? t.number
}
function pillPeriod(time: string | null) {
  if (!time) return 'Без времени'
  const hour = Number(time.slice(0, 2))
  return hour < 6 ? 'Ночь' : hour < 12 ? 'Утро' : hour < 18 ? 'Обед' : 'Вечер'
}
</script>
<template>
  <div class="today-page">
    <header class="today-heading">
      <DateSelector
        :date="vm.selectedDate"
        :today="vm.snapshot?.today ?? ''"
        :loading="vm.loading"
        @select="vm.selectDate"
      />
      <span class="save-indicator" :class="vm.status" role="status"
        ><i />{{ vm.loading ? 'загрузка…' : saveLabel }}</span
      >
    </header>
    <p v-if="vm.error" :class="vm.backendPending ? 'backend-notice' : 'error'" role="alert">
      {{ vm.error }} <button type="button" class="text-button" @click="vm.retry">Повторить</button>
    </p>
    <p v-if="vm.pending" class="offline-notice" role="status">
      Изменения сохранены на устройстве. Отправлю их при восстановлении связи.
    </p>
    <ActiveTimer
      v-if="vm.activeTimer"
      :task="vm.activeTimer"
      @stop="
        vm.taskCommand(
          vm.activeTimer.id,
          'task_stop',
          undefined,
          vm.activeTimer.date ?? vm.snapshot?.today,
        )
      "
    />
    <Card class="rings-panel"
      ><DayRings
        :values="vm.snapshot?.rings ?? null"
        :has-trackers="
          vm.snapshot
            ? vm.snapshot.trackers.some((t) => t.group !== 'pills' && t.impact > 0)
            : undefined
        "
    /></Card>
    <template v-if="vm.snapshot">
      <HealthPanel
        :snapshot="vm.snapshot"
        :comparison="vm.comparison"
        :period="vm.period"
        :expanded="vm.expanded"
        :health="vm.health"
        :dirty="vm.healthDirty"
        :saving="vm.healthSaving"
        @health="Object.assign(vm.health, $event)"
        @period="vm.period = $event"
        @expanded="vm.expanded = $event"
        @sleep="vm.rememberHealth('sleep')"
        @rating="vm.rememberHealth('day', $event)"
        @save="vm.saveHealth"
        @cancel="vm.cancelHealth"
        @wellbeing="sheets?.openWellbeing()"
      />
      <Card class="pills-panel"
        ><div class="panel-heading">
          <h2>Таблетки</h2>
          <span class="muted">по времени</span>
        </div>
        <p v-if="!pills.length" class="muted empty-inline">
          Нет назначенных трекеров. <RouterLink to="/more/trackers">Настроить</RouterLink>
        </p>
        <div
          v-for="pill in pills"
          :key="pill.id"
          class="pill-row"
          :class="{ unavailable: !pill.available }"
        >
          <span class="pill-period">{{ pillPeriod(pill.time) }}</span
          ><span class="pill-name"
            ><time>{{ pill.time?.slice(0, 5) ?? '—' }}</time> · {{ pill.name
            }}<small v-if="!pill.available" class="pill-lock"
              ><span role="img" aria-label="Заблокировано">🔒</span> откроется в
              {{ pill.unlockAt?.slice(0, 5) ?? '—' }}</small
            ></span
          ><label class="pill-switch"
            ><span class="sr-only">{{ pill.name }}</span
            ><input
              type="checkbox"
              role="switch"
              :checked="checked(pill)"
              :disabled="!pill.available"
              :title="!pill.available ? `откроется в ${pill.unlockAt?.slice(0, 5) ?? '—'}` : pill.name"
              @change="vm.setEntry(pill.id, ($event.target as HTMLInputElement).checked)" /><span
          /></label></div
      ></Card>
      <TaskList
        :tasks="vm.displayTasks"
        :timer-blocked="!vm.timersReady || !!vm.activeTimer"
        @change="vm.taskCommand"
        @edit="sheets?.openTask($event)"
        @reorder="vm.write('reorder', { ids: $event })"
      >
        <template #footer>
          <button v-if="vm.inbox.length" type="button" class="inbox-link" @click="sheets?.openInbox()">Куча ({{ vm.inbox.length }})</button>
        </template>
      </TaskList>
      <ActionsPanel
        :actions="vm.snapshot.actions"
        :end="vm.snapshot.actionAxisEnd"
        @edit="sheets?.openAction($event)"
      />
      <Card class="trackers-panel"
        ><div class="panel-heading"><h2>Трекеры сегодня</h2></div>
        <p v-if="!trackers.length" class="muted empty-inline">
          На эту дату ничего не запланировано.
        </p>
        <div class="tracker-capsules">
          <button
            v-for="tracker in trackers"
            :key="tracker.id"
            type="button"
            class="tracker-capsule"
            :class="{
              marked: tracker.kind === 'check' ? checked(tracker) : trackerNumber(tracker) != null,
            }"
            :aria-pressed="tracker.kind === 'check' ? checked(tracker) : undefined"
            @click="
              tracker.kind === 'check'
                ? vm.setEntry(tracker.id, !checked(tracker))
                : sheets?.openNumber(tracker)
            "
          >
            {{ tracker.name
            }}<template v-if="tracker.kind !== 'check' && trackerNumber(tracker) != null">
              · {{ decimal(trackerNumber(tracker) ?? null) }} {{ tracker.unit }}</template
            >
          </button>
        </div></Card
      >
      <div class="quick-actions">
        <Button tone="blue" @click="sheets?.openAction()">+ действие</Button
        ><Button tone="blue" @click="sheets?.openTaskMenu()">+ дело</Button>
        <Button tone="blue" @click="openExpense">+ трата</Button>
      </div>
    </template>
    <template v-else
      ><Card
        v-for="title in ['Сон и самочувствие', 'Таблетки', 'Дела на сегодня', 'Трекеры сегодня']"
        :key="title"
        :title="title"
        class="pending-panel"
        ><p class="muted">
          {{
            vm.loading
              ? 'Загружаю…'
              : vm.backendPending
                ? 'Будет доступно после обновления базы.'
                : 'Данные пока недоступны.'
          }}
        </p></Card
      ></template
    >
    <p v-if="money.notice" class="muted" role="status">{{ money.notice }}</p>
    <OperationSheet v-if="expenseOpen" :open="true" :snapshot="money.snapshot" :busy="money.loading || money.saving" :error="money.error" :save="money.write" @close="expenseOpen = false" />
    <TodaySheets ref="sheets" :model="vm" />
  </div>
</template>
