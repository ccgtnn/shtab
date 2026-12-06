<script setup lang="ts">
import { Button, Sheet } from '@/shared'
import type { TrackerSettingsForm } from '../useTrackerSettings'
import { trackerGroups as groups } from '../trackerLabels'
defineProps<{open:boolean;title:string;busy:boolean;error:string}>()
const form=defineModel<TrackerSettingsForm>('form',{required:true})
const emit=defineEmits<{close:[];save:[];dayToggle:[day:number]}>()
const weekdays=['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
</script>
<template>
    <Sheet
      :open="open"
      :title="title"
      @close="emit('close')"
      ><form class="stack" @submit.prevent="emit('save')">
        <label class="field"
          >Название<input v-model="form.name" class="input" maxlength="200" required
        /></label>
        <div class="form-columns">
          <label class="field"
            >Тип<select v-model="form.kind" class="input">
              <option value="check">Переключатель</option>
              <option value="number">Число</option>
              <option value="scale">Шкала 1–10</option>
            </select></label
          ><label class="field"
            >Группа<select v-model="form.group" class="input" aria-label="Группа">
              <option v-for="(label, key) in groups" :key="key" :value="key">{{ label }}</option>
            </select></label
          >
        </div>
        <label class="field"
          >Влияние −3…+3<input
            v-model.number="form.impact"
            class="input"
            type="number"
            min="-3"
            max="3"
            step="1"
            required /></label
        ><label class="field"
          >Расписание<select v-model="form.scheduleType" class="input">
            <option value="daily">Каждый день</option>
            <option value="weekdays">Выбранные дни недели</option>
            <option value="weekly">Еженедельно</option>
            <option value="interval">Каждые N дней</option>
            <option value="after_done">Через N дней после выполнения</option>
          </select></label
        >
        <label v-if="form.scheduleType === 'interval' || form.scheduleType === 'after_done'" class="field">
          Интервал (дней)<input v-model.number="form.intervalDays" class="input" type="number" min="1" max="3650" step="1" required />
          <span v-if="form.scheduleType === 'after_done'" class="muted">После пропуска трекер остаётся доступен до выполнения.</span>
        </label>
        <fieldset v-if="form.scheduleType === 'weekdays' || form.scheduleType === 'weekly'" class="weekday-field">
          <legend>Дни недели</legend>
          <button
            v-for="(day, index) in weekdays"
            :key="day"
            type="button"
            :aria-pressed="form.scheduleDays.includes(index + 1)"
            @click="emit('dayToggle',index + 1)"
          >
            {{ day }}
          </button>
        </fieldset>
        <div class="form-columns">
          <label class="field">Время<input v-model="form.time" class="input" type="time" /></label
          ><label class="field"
            >Единица<input v-model="form.unit" class="input" maxlength="40" placeholder="кг, мин…"
          /></label>
        </div>
        <label class="field"
          >Начало<input v-model="form.startsOn" class="input" type="date" required
        /></label>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <Button type="submit" :disabled="busy">Сохранить</Button>
      </form></Sheet
    >
</template>
