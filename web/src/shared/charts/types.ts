import type { Tone } from '../ui/types'
export interface PlotPoint { x: number; y: number | null }
export interface PlotSeries {
  id: string
  label: string
  tone?: Tone
  color?: string
  axis?: 'reps'
  points: PlotPoint[]
  dashed?: boolean
  showLine?: boolean
  showValues?: boolean
  pointStyle?: 'circle' | 'star'
  pointColors?: string[]
  pointRadius?: number
}
export interface PlotLabel { x: number; day: string; label: string; tooltipTitle?: string }
export interface SleepSegment { from: number; to: number; tone: string }
