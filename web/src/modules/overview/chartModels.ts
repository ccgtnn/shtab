import type { Reactive } from 'vue'
import type { useOverviewCharts } from './useOverviewCharts'
export type OverviewChartsModel = Reactive<ReturnType<typeof useOverviewCharts>>
