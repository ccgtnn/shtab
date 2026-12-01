import { expect, it } from 'vitest'
import type { OverviewStats, OverviewDay } from '@/api'
import { buildAnalysisPrompt, healthSeries, newestSleepFirst, rangeStart, weightSeries } from './chartPresentation'
function day(date: string, mood: number | null, sleepScore: number | null = null): OverviewDay {
  return { date, mood, sleepScore, energy: null, wellbeing: null, efficiency: null, hasNotes: false, bedLocal: null, wakeLocal: null, sleepMinutes: null,
    rings: { tasks: 0, sleep: 0, pills: 0, trackers: 0 }, actionsGood: 0, actionsBad: 0 }
}
it('preserves missing line values and a genuine zero sleep score', () => {
  const rows = [day('2025-01-01', 7, 0), day('2025-01-02', null), day('2025-01-03', 5, 8)]
  expect(healthSeries(rows, ['mood', 'sleepScore']).map(series => series.points.map(p => p.y))).toEqual([[7, null, 5], [0, null, 8]])
})
it('sorts the sleep ribbon newest first without changing the source order', () => {
  const rows = [day('2025-01-01', 7), day('2025-01-03', 5), day('2025-01-02', null)]
  expect(newestSleepFirst(rows).map(row => row.date)).toEqual(['2025-01-03', '2025-01-02', '2025-01-01'])
  expect(rows[0]?.date).toBe('2025-01-01')
  expect(rangeStart('2025-01-07', '7', rows)).toBe('2025-01-01')
  expect(rangeStart('2025-01-07', 'all', [day('2025-01-01', null), day('2025-01-03', 5)])).toBe('2025-01-03')
  expect(rangeStart('2025-01-07', 'all', [], [{ date: '2025-01-02' }])).toBe('2025-01-02')
})
it('builds a compact Russian prompt from selected lines and SQL averages, without inventing missing means', () => {
  const averages: OverviewStats = { mood: 6, energy: 9, wellbeing: null, efficiency: null, bedtime: 15, sleepScore: 4, sleepMinutes: 480, counts: { mood: 2, energy: 1, wellbeing: 0, efficiency: 0, sleepScore: 2, sleepMinutes: 2, bedtime: 2 } }
  const result = buildAnalysisPrompt('2025-01-01', '2025-01-03', [day('2025-01-01', 7, 0), day('2025-01-02', null), day('2025-01-03', 5, 8)], ['mood', 'sleepScore'], averages)
  expect(result).toContain('Проанализируй мои показатели за 2025-01-01 — 2025-01-03')
  expect(result).toContain('Дата; Настроение; Оценка сна\n2025-01-01; 7; 0\n2025-01-02; —; —\n2025-01-03; 5; 8')
  expect(result).toContain('Настроение: 6; Оценка сна: 4')
  expect(result).not.toContain('Энергия')
  expect(buildAnalysisPrompt('2025-01-01', '2025-01-03', [], ['mood'], null)).toContain('Настроение: недоступно')
})
it('uses SQL regression endpoints and starts the dashed forecast at trend_line.to', () => {
  const result = weightSeries({ trackerId: 'tracker-a', target: 80, points: [{ date: '2025-01-01', value: 90 }, { date: '2025-01-08', value: 89 }], trendKgPerWeek: -1, forecastDate: '2025-03-12', trendLine: { from: { date: '2025-01-01', value: 90.5 }, to: { date: '2025-01-08', value: 89.5 } } }, '2025-01-01', '2025-01-08')
  expect(result.series.find(series => series.id === 'forecast')).toMatchObject({ dashed: true, points: [{ y: 89.5 }, { y: 80 }] })
  expect(result.labels.at(-1)?.day).toBe('2025-03-12')
  expect(result.series.find(series => series.id === 'weight')?.showLine).toBe(false)
  expect(result.series.find(series => series.id === 'regression')).toMatchObject({ points: [{ y: 90.5 }, { y: 89.5 }] })
})
