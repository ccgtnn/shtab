import { nextTick, ref } from 'vue'
import { expect, it } from 'vitest'
import { useChartWindow } from './useChartWindow'
import { dayX, weightWindow } from './chartPresentation'
import type { WeightOverview } from '@/api'
it('clamps the visible interval and resets it when the selected period changes', async () => {
  const bounds = ref<[number, number]>([1, 30])
  const range = useChartWindow(bounds)
  range.value = [-90, 999]
  expect(range.value).toEqual([1, 30])
  range.value = [10, 20]
  bounds.value = [24, 30]
  expect(range.value[0]).toBeGreaterThanOrEqual(24)
  expect(range.value[1]).toBeLessThanOrEqual(30)
  await nextTick()
  expect(range.value).toEqual([24, 30])
})
it('defaults weight to the first measurement through today plus four weeks, keeping the goal forecast expandable', () => {
  const weight: WeightOverview = { trackerId: 'tracker-a', target: 80, points: [{ date: '2025-01-01', value: 90 }], trendKgPerWeek: -1, forecastDate: '2025-06-01', trendLine: null }
  const dates = weightWindow(weight, '2025-01-30')
  expect(dates.initial).toEqual([dayX('2025-01-01'), dayX('2025-02-27')])
  expect(dates.bounds).toEqual([dayX('2025-01-01'), dayX('2025-06-01')])
  const bounds = ref(dates.bounds), initial = ref(dates.initial)
  const range = useChartWindow(bounds, initial)
  expect(range.value).toEqual(dates.initial)
  range.value = dates.bounds
  expect(range.value).toEqual(dates.bounds)
  range.value = [dayX('2020-01-01'), dayX('2030-01-01')]
  expect(range.value).toEqual(dates.bounds)
})
