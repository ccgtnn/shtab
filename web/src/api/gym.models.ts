export type GymKind = 'weighted' | 'bodyweight'
export interface GymRow { exercise_id: string; weight_kg: number | null; reps: number[] }
export interface GymExercise { id: string; name: string; kind: GymKind; sort_order: number; archived_at: string | null; previous: { date: string; weight_kg: number | null; reps: number[] } | null }
export interface GymSnapshot { today: string; date: string; version: number; exercises: GymRow[]; catalog: GymExercise[] }
export interface GymProgress { exercise_id: string; unit: 'kg' | 'reps'; from: string; to: string; points: { date: string; value: number; is_record: boolean; is_personal_best: boolean }[]; personal_best: { date: string; value: number } | null }
export interface GymSummary { from: string; to: string; workouts: number; sets: number; records: number }
export interface GymVolumePoint { date: string; exercise_id: string; volume_kg: number | null; reps: number; sets: number }
