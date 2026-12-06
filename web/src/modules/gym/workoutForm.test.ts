import { expect, it } from 'vitest'
import type { GymSnapshot } from '@/api'
import { prepareWorkout } from './workoutForm'

const snapshot: GymSnapshot = {
  today: '2025-01-08', date: '2025-01-08', version: 3, exercises: [],
  catalog: [
    { id: 'weighted', name: 'Жим', kind: 'weighted', sort_order: 0, archived_at: null, previous: null },
    { id: 'bodyweight', name: 'Отжимания', kind: 'bodyweight', sort_order: 1, archived_at: null, previous: null },
  ],
}
it('serializes active rows only, removes bodyweight weight and copies repetitions', () => {
  const reps = [8, 9]
  const result = prepareWorkout({ snapshot, version: 3, clear: false, rows: [
    { exercise_id: 'weighted', weight_kg: 40, reps: [] },
    { exercise_id: 'bodyweight', weight_kg: 10, reps },
  ] })
  reps.push(12)
  expect(result).toEqual({ kind: 'save_workout', body: { expected_version: 3, exercises: [{ exercise_id: 'bodyweight', weight_kg: null, reps: [8, 9] }] } })
})
it('rejects invalid form values and allows clearing without exercises', () => {
  const base = { snapshot, version: 3, clear: false }
  expect(prepareWorkout({ ...base, rows: [] })).toHaveProperty('error')
  expect(prepareWorkout({ ...base, rows: [{ exercise_id: 'weighted', weight_kg: null, reps: [8] }] })).toHaveProperty('error', 'Жим: укажите вес от 0,01 до 1000 кг с точностью до сотых.')
  expect(prepareWorkout({ ...base, rows: [{ exercise_id: 'weighted', weight_kg: 40, reps: [1000] }] })).toHaveProperty('error')
  expect(prepareWorkout({ ...base, clear: true, rows: [] })).toEqual({ kind: 'clear_workout', body: { expected_version: 3 } })
})
