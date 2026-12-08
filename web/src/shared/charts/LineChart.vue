<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chart, LineController, LineElement, PointElement, LinearScale, Tooltip, type ChartDataset, type Plugin,type TooltipItem } from 'chart.js'
import type { PlotLabel, PlotPoint, PlotSeries } from './types'
Chart.register(LineController, LineElement, PointElement, LinearScale, Tooltip)
const props = defineProps<{ title: string; series: PlotSeries[]; labels: PlotLabel[]; yMin?: number; yMax?: number; values?: boolean; xMin?: number; xMax?: number; formatY?: (value:number)=>string }>()
const emit = defineEmits<{ select: [date: string] }>()
const canvas = ref<InstanceType<typeof globalThis.HTMLCanvasElement>>()
let chart: Chart<'line', PlotPoint[]> | undefined
function color(name: string) { return globalThis.getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim() }
function datasets(): ChartDataset<'line', PlotPoint[]>[] {
  return props.series.map(series => ({ label: series.label, data: series.points.map(p => ({ ...p })),
    borderColor: series.color ?? color(series.tone ?? 'blue'), backgroundColor: series.color ?? color(series.tone ?? 'blue'), yAxisID: series.axis ?? 'y', borderWidth: 2,
    pointBackgroundColor: series.pointColors, pointBorderColor: series.pointColors,
    pointStyle: series.pointStyle ?? 'circle', pointRadius: series.pointRadius ?? 2, pointHitRadius: 10, borderDash: series.dashed ? [5, 5] : [],
    showLine: series.showLine !== false, spanGaps: false, tension: 0 }))
}
const pointLabels: Plugin<'line'> = {
  id: 'shtabPointLabels',
  afterDatasetsDraw(instance) {
    if (!props.values) return
    const ctx = instance.ctx
    ctx.save(); ctx.fillStyle = color('text'); ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
    props.series.forEach((series, dataset) => {
      if (!series.showValues) return
      instance.getDatasetMeta(dataset).data.forEach((element, index) => {
        const point = series.points[index]
        if (point?.y == null || (props.xMin != null && point.x < props.xMin) || (props.xMax != null && point.x > props.xMax)) return
        const x = Math.max(instance.chartArea.left + 16, Math.min(instance.chartArea.right - 16, element.x))
        ctx.fillText(new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(point.y), x, Math.max(instance.chartArea.top + 12, element.y - 9))
      })
    })
    ctx.restore()
  },
}
onMounted(() => {
  if (!canvas.value) return
  chart = new Chart<'line', PlotPoint[]>(canvas.value, {
    type: 'line', data: { datasets: datasets() }, plugins: [pointLabels],
    options: { locale: 'ru-RU', responsive: true, maintainAspectRatio: false, animation: false, parsing: false,
      layout: { padding: { top: 16, right: 8 } },
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      plugins: { tooltip: { callbacks: { title: items => {
        const label = props.labels.find(label => label.x === items[0]?.parsed.x)
        return label?.tooltipTitle ?? label?.day ?? ''
      }, ...(props.formatY?{label:(item:TooltipItem<'line'>)=>`${item.dataset.label}: ${props.formatY!(item.parsed.y??0)}`}:{}) } } },
      scales: { x: { type: 'linear', min: props.xMin ?? props.labels[0]?.x, max: props.xMax ?? props.labels.at(-1)?.x, ticks: { maxTicksLimit: 6, precision: 0, color: color('muted'), callback: value => new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(Number(value) * 86400000)) }, grid: { display: false } },
        y: { min: props.yMin, max: props.yMax, ticks: { color: color('muted'), maxTicksLimit: 6, ...(props.formatY?{callback:(value:string|number)=>props.formatY!(Number(value))}:{}) }, grid: { color: color('border') }, afterFit: axis => { axis.width = props.formatY?50:40 } },
        reps: { axis: 'y', type: 'linear', position: 'right', display: props.series.some(series => series.axis === 'reps'),
          beginAtZero: true, title: { display: true, text: 'Повторы', color: color('muted') },
          ticks: { color: color('muted'), precision: 0 }, grid: { drawOnChartArea: false } } },
      onClick(event) {
        if (event.x == null || !chart?.scales.x) return
        const value = chart.scales.x.getValueForPixel(event.x)
        if (value == null) return
        const label = props.labels.find(label => label.x === Math.round(value))
        if (label) emit('select', label.day)
      },
    },
  })
})
watch([() => props.series, () => props.labels, () => props.yMin, () => props.yMax, () => props.values, () => props.xMin, () => props.xMax], () => {
  if (!chart) return
  chart.data.datasets = datasets()
  const y = chart.options.scales?.y
  if (y) { y.min = props.yMin; y.max = props.yMax }
  const reps = chart.options.scales?.reps
  if (reps) reps.display = props.series.some(series => series.axis === 'reps')
  const x = chart.options.scales?.x
  if (x) { x.min = props.xMin ?? props.labels[0]?.x; x.max = props.xMax ?? props.labels.at(-1)?.x }
  chart.update('none')
})
onBeforeUnmount(() => { chart?.destroy(); chart = undefined })
</script>
<template><div class="plot-frame"><canvas ref="canvas" role="img" :aria-label="title">{{ title }}</canvas></div></template>
<style scoped>.plot-frame { height: 17rem; position: relative; width: 100%; min-width: 0; overflow: hidden; }.plot-frame canvas { max-width: 100%; }</style>
