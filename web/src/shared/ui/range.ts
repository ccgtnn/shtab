export type SliderRange = [number, number]
// Display coordinates only. Persisted dates, metrics and forecasts are supplied by SQL.
export function clampRange(value: SliderRange, min: number, max: number): SliderRange {
  const end = Math.max(min, max)
  const clamp = (n: number, fallback: number) => Number.isFinite(n) ? Math.max(min, Math.min(end, Math.round(n))) : fallback
  const from = clamp(value[0], min), to = clamp(value[1], end)
  const start = Math.min(from, to), finish = Math.max(from, to)
  if (end > min && start === finish) return finish < end ? [start, finish + 1] : [start - 1, finish]
  return [start, finish]
}
