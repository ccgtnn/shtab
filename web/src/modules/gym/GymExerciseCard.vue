<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Card, DragSlider, decimal } from '@/shared'
import type { GymExercise, GymRow } from '@/api'
const props = defineProps<{ exercise: GymExercise; row: GymRow; originalWeight: number | null; editing: boolean; locked: boolean; selected: boolean }>()
const emit = defineEmits<{ change: [row: GymRow]; select: [] }>()
const weightOpen = ref(false)
const editingSet = ref<number | null>(null)
const repInput = ref<HTMLInputElement[]>()
watch(() => props.editing, () => {
  weightOpen.value = false
  editingSet.value = null
})
function add() {
  const last = props.row.reps.filter(n => Number.isInteger(n) && n >= 1 && n <= 999).at(-1)
  const next = last ?? props.exercise.previous?.reps.at(-1) ?? 8
  emit('change', { ...props.row, reps: [...props.row.reps, next] })
}
async function editSet(index: number) {
  editingSet.value = index
  await nextTick()
  repInput.value?.[0]?.focus()
}
const weightText = (n: number | null) => n == null ? 'вес' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n) + ' кг'
function weight(n: number | null) { emit('change', { ...props.row, weight_kg: n }) }
function reps(index: number, n: number) { const next = [...props.row.reps]; next[index] = n; emit('change', { ...props.row, reps: next }) }
function remove(index: number) { editingSet.value = null; emit('change', { ...props.row, reps: props.row.reps.filter((_, i) => i !== index) }) }
</script>
<template>
  <Card class="gym-exercise" :class="{ selected }">
    <div class="gym-exercise-heading">
      <button type="button" class="gym-name" :aria-pressed="selected" @click="emit('select')">{{ exercise.name }}</button>
      <button v-if="exercise.kind === 'weighted'" type="button" class="gym-weight" :disabled="!editing || locked" :aria-label="`Вес: ${exercise.name}`" :aria-expanded="weightOpen" @click="weightOpen = !weightOpen">{{ weightText(row.weight_kg) }}</button>
    </div>
    <div v-if="exercise.kind === 'weighted' && editing && weightOpen" class="gym-weight-editor">
      <fieldset :disabled="locked">
        <DragSlider :model-value="row.weight_kg ?? 0" :original-value="originalWeight" :min="0" :max="200" :step="0.5" label="Вес, кг" @update:model-value="weight($event)" />
        <label class="field">Точный вес, кг<input class="input" type="number" min="0.01" max="1000" step="0.01" inputmode="decimal" :value="row.weight_kg" :aria-label="`Точный вес: ${exercise.name}`" @input="weight(($event.target as HTMLInputElement).value === '' ? null : Number(($event.target as HTMLInputElement).value))" /></label>
        <button type="button" class="gym-weight" @click="weightOpen = false">Готово</button>
      </fieldset>
    </div>
    <div class="gym-sets">
      <div v-for="(rep, i) in row.reps" :key="i" class="gym-set">
        <input v-if="editing && editingSet === i" ref="repInput" type="number" inputmode="numeric" min="1" max="999" step="1" :disabled="locked" :aria-label="`${exercise.name}: подход ${i + 1}, повторы`" :value="rep || ''" @input="reps(i, Number(($event.target as HTMLInputElement).value))" @blur="editingSet = null" @keydown.enter.prevent="editingSet = null" />
        <button v-else-if="editing" type="button" class="gym-reps" :disabled="locked" :aria-label="`Изменить повторы: ${exercise.name}, подход ${i + 1}`" @click="editSet(i)">{{ rep }}</button>
        <span v-else>{{ rep }}</span>
        <button v-if="editing" type="button" :disabled="locked" :aria-label="`Убрать подход ${i + 1}: ${exercise.name}`" @click="remove(i)">×</button>
      </div>
      <button v-if="editing" type="button" class="gym-add" :disabled="locked || row.reps.length >= 50" :aria-label="`Добавить подход: ${exercise.name}`" @click="add">+ подход</button>
    </div>
    <p class="muted gym-previous"><template v-if="exercise.previous">Прошлый раз: <template v-if="exercise.kind === 'weighted'">{{ weightText(exercise.previous.weight_kg) }} · </template>{{ exercise.previous.reps.map(n => decimal(n)).join(' · ') }} <small>({{ exercise.previous.date.split('-').reverse().join('.') }})</small></template><template v-else>Первый раз</template></p>
  </Card>
</template>
