import type { GymRow, GymSnapshot, WriteOperation } from '@/api'

type WorkoutInput = { rows: GymRow[]; snapshot: GymSnapshot; version: number; clear: boolean }
type WorkoutResult = { body: WriteOperation['body']; kind: string } | { error: string }

// Form validation and serialization only; SQL remains authoritative.
export function prepareWorkout({ rows, snapshot, version, clear }: WorkoutInput): WorkoutResult {
  const active = rows.filter(row => row.reps.length)
  const catalog = new Map(snapshot.catalog.map(exercise => [exercise.id, exercise]))
  if (!clear) {
    if (!active.length || active.length > 50) {
      return { error: active.length ? 'Можно сохранить до 50 упражнений.' : 'Добавьте хотя бы один подход к любому упражнению.' }
    }
    for (const row of active) {
      const exercise = catalog.get(row.exercise_id)
      const name = exercise?.name ?? row.exercise_id
      const weight = row.weight_kg
      if (row.reps.length > 50 || row.reps.some(n => !Number.isInteger(n) || n < 1 || n > 999)) {
        return { error: `${name}: до 50 подходов, повторы — целое число от 1 до 999.` }
      }
      if (exercise?.kind === 'weighted' && (weight == null || !Number.isFinite(weight) || weight < .01 || weight > 1000 || Math.abs(weight * 100 - Math.round(weight * 100)) > 1e-7)) {
        return { error: `${name}: укажите вес от 0,01 до 1000 кг с точностью до сотых.` }
      }
    }
  }
  return {
    kind: clear ? 'clear_workout' : 'save_workout',
    body: { expected_version: version, ...(!clear ? { exercises: active.map(r => ({ exercise_id: r.exercise_id, reps: [...r.reps], weight_kg: catalog.get(r.exercise_id)?.kind === 'bodyweight' ? null : r.weight_kg })) } : {}) },
  }
}
