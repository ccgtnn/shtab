<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button, Card, DragSlider, Sheet, decimal } from '@/shared'
import type { GymExercise, GymRow } from '@/api'
const props = defineProps<{ exercise: GymExercise; row: GymRow; originalWeight: number | null; editing: boolean; locked: boolean; selected: boolean }>()
const emit = defineEmits<{ change: [row: GymRow]; select: [] }>()
const weightOpen = ref(false)
const editingSet = ref<number | null>(null)
const draftReps = ref<number | string>(8)
const validReps = computed(() => Number.isInteger(draftReps.value) && Number(draftReps.value) >= 1 && Number(draftReps.value) <= 999)
const setColors = ['blue', 'blue-purple', 'purple', 'purple-red', 'red'] as const
watch(() => props.locked, locked => { if (locked) editingSet.value = null })
watch(() => props.editing, () => {
  weightOpen.value = false
  editingSet.value = null
})
function add() {
  const last = props.row.reps.filter(n => Number.isInteger(n) && n >= 1 && n <= 999).at(-1)
  const next = last ?? props.exercise.previous?.reps.at(-1) ?? 8
  emit('change', { ...props.row, reps: [...props.row.reps, next] })
}
function editSet(index: number, reps: number) {
  draftReps.value = reps
  editingSet.value = index
}
function stepReps(delta: number) {
  draftReps.value = Math.min(999, Math.max(1, Math.trunc(Number(draftReps.value)) + delta))
}
function saveSet() {
  const index = editingSet.value
  if (index == null || !validReps.value || props.locked) return
  const next = [...props.row.reps]
  next[index] = Number(draftReps.value)
  emit('change', { ...props.row, reps: next })
  editingSet.value = null
}
function removeSet() {
  if (editingSet.value == null || props.locked) return
  emit('change', { ...props.row, reps: props.row.reps.filter((_, i) => i !== editingSet.value) })
  editingSet.value = null
}
const weightText = (n: number | null) => n == null ? 'вес' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n) + ' кг'
function weight(n: number | null) { emit('change', { ...props.row, weight_kg: n }) }
</script>
<template>
  <Card class="gym-exercise" :class="{ selected }">
    <div class="gym-exercise-heading">
      <button type="button" class="gym-name" :aria-pressed="selected" @click="emit('select')">{{ exercise.name }}</button>
      <button v-if="exercise.kind === 'weighted'" type="button" class="gym-weight" :disabled="!editing || locked" :aria-label="`Вес: ${exercise.name}`" :aria-expanded="weightOpen" @click="weightOpen = !weightOpen">{{ weightText(row.weight_kg) }}</button>
      <button v-if="editing" type="button" class="gym-add" :disabled="locked || row.reps.length >= 50" :aria-label="`Добавить подход: ${exercise.name}`" @click="add">+</button>
    </div>
    <div v-if="exercise.kind === 'weighted' && editing && weightOpen" class="gym-weight-editor">
      <fieldset :disabled="locked">
        <DragSlider :model-value="row.weight_kg ?? 0" :original-value="originalWeight" :min="0" :max="200" :step="0.5" label="Вес, кг" @update:model-value="weight($event)" />
        <label class="field">Точный вес, кг<input class="input" type="number" min="0.01" max="1000" step="0.01" inputmode="decimal" :value="row.weight_kg" :aria-label="`Точный вес: ${exercise.name}`" @input="weight(($event.target as HTMLInputElement).value === '' ? null : Number(($event.target as HTMLInputElement).value))" /></label>
        <button type="button" class="gym-weight" @click="weightOpen = false">Готово</button>
      </fieldset>
    </div>
    <div v-if="row.reps.length" class="gym-sets">
      <template v-for="(rep, i) in row.reps" :key="i">
        <button v-if="editing" type="button" class="gym-set" :data-tone="setColors[Math.min(i, 4)]" :disabled="locked" aria-haspopup="dialog" :aria-label="`Изменить повторы: ${exercise.name}, подход ${i + 1}`" @click="editSet(i, rep)">{{ rep }}</button>
        <span v-else class="gym-set" :data-tone="setColors[Math.min(i, 4)]">{{ rep }}</span>
      </template>
    </div>
    <Sheet v-if="editing" :open="editingSet !== null" :title="`Подход ${(editingSet ?? 0) + 1}`" @close="editingSet = null">
      <form v-if="editingSet !== null" class="stack" @submit.prevent="saveSet">
        <div class="gym-rep-stepper">
          <Button tone="blue" aria-label="Убавить повтор" :disabled="Number(draftReps) <= 1" @click="stepReps(-1)">−</Button>
          <input v-model.number="draftReps" class="input" type="number" inputmode="numeric" min="1" max="999" step="1" required :aria-label="`${exercise.name}: подход ${editingSet + 1}, повторы`" />
          <Button tone="blue" aria-label="Добавить повтор" :disabled="Number(draftReps) >= 999" @click="stepReps(1)">+</Button>
        </div>
        <Button type="submit" :disabled="!validReps">Готово</Button>
        <Button tone="red" @click="removeSet">Удалить подход</Button>
      </form>
    </Sheet>
    <p class="muted gym-previous"><template v-if="exercise.previous">Прошлый раз: <template v-if="exercise.kind === 'weighted'">{{ weightText(exercise.previous.weight_kg) }} · </template>{{ exercise.previous.reps.map(n => decimal(n)).join(' · ') }} <small>({{ exercise.previous.date.split('-').reverse().join('.') }})</small></template><template v-else>Первый раз</template></p>
  </Card>
</template>
