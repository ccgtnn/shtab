export type DifficultyBand = 'excellent' | 'good' | 'steady' | 'low' | 'poor'
export interface DifficultyHistory { lastBand: DifficultyBand | null; interrupted?: boolean }
export const clampDifficulty = (d: number) => Math.min(100, Math.max(1, Math.round(d)))
export function qualityBand(q: number): DifficultyBand {
  return q >= .92 ? 'excellent' : q >= .85 ? 'good' : q >= .65 ? 'steady' : q >= .50 ? 'low' : 'poor'
}
export function staircase(d: number, q: number, history: DifficultyHistory): number {
  if (history.interrupted) return d
  const band = qualityBand(q)
  const delta = band === 'excellent' ? 5 : band === 'good' ? (history.lastBand === 'good' ? 3 : 0)
    : band === 'low' ? -3 : band === 'poor' ? -5 : 0
  return clampDifficulty(d + delta)
}
