<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Tone } from './types'
const props = withDefaults(defineProps<{ id?: string; modelValue: number; originalValue?: number | null; min: number; max: number; step: number; label: string; tone?: Tone; formatValue?: (value: number) => string; suffix?: string; bounds?: boolean }>(), { tone: 'blue', suffix: '' })
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const id = props.id ?? `drag-${crypto.randomUUID()}`
const track = ref<HTMLElement>(), native = ref<HTMLInputElement>()
const format = (value: number) => props.formatValue?.(value) ?? String(value)
const changed = computed(() => props.originalValue != null && props.originalValue !== props.modelValue)
const position = (value: number) => Math.max(0, Math.min(100, (value - props.min) / (props.max - props.min) * 100))
let gesture: { pointer: number; x: number; y: number; value: number; original: number; horizontal: boolean } | null = null
function down(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  gesture = { pointer: event.pointerId, x: event.clientX, y: event.clientY, value: Math.max(props.min, Math.min(props.max, props.modelValue)), original: props.modelValue, horizontal: false }
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  native.value?.focus({ preventScroll: true })
}
function move(event: PointerEvent) {
  if (!gesture || event.pointerId !== gesture.pointer) return
  const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y
  if (!gesture.horizontal) {
    if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { end(event); return }
    if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return
    gesture.horizontal = true
  }
  if (event.cancelable) event.preventDefault()
  const width = track.value?.getBoundingClientRect().width ?? 0
  if (!width) return
  const raw = gesture.value + dx / width * (props.max - props.min)
  const value = Math.max(props.min, Math.min(props.max, props.min + Math.round((raw - props.min) / props.step) * props.step))
  if (value !== props.modelValue) emit('update:modelValue', value)
}
function cancel() { if (gesture?.horizontal && props.modelValue !== gesture.original) emit('update:modelValue', gesture.original); gesture = null }
function end(event: PointerEvent) {
  if (gesture?.pointer !== event.pointerId) return
  gesture = null
  const element = event.currentTarget as HTMLElement
  if (element.hasPointerCapture?.(event.pointerId)) element.releasePointerCapture(event.pointerId)
}
</script>
<template><div class="field drag-slider" :style="{ '--slider-tone': `var(--${tone})` }"><div class="drag-slider-heading"><label :for="id">{{ label }}</label><output :for="id" class="drag-slider-output" :class="{ changed }"><template v-if="changed">{{ format(originalValue!) }} → {{ format(modelValue) }}</template><template v-else>{{ format(modelValue) }}{{ suffix }}</template></output></div><input :id="id" ref="native" class="drag-slider-native" type="range" :min="min" :max="max" :step="step" :value="Math.max(min, Math.min(max, modelValue))" :aria-label="label" :aria-valuetext="format(modelValue)" :style="{ accentColor: `var(--${tone})` }" @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))" /><div ref="track" class="drag-slider-track"><div class="drag-slider-rail"><i :style="{ width: `${position(modelValue)}%` }" /></div><b v-if="changed" class="drag-slider-original" :style="{ left: `${position(originalValue!)}%` }" aria-hidden="true" /><button type="button" class="drag-slider-thumb" :style="{ left: `${position(modelValue)}%` }" tabindex="-1" aria-hidden="true" @pointerdown="down" @pointermove="move" @pointerup="end" @pointercancel="cancel" @lostpointercapture="cancel" @click.stop.prevent /></div><div v-if="bounds" class="drag-slider-bounds"><span>{{ format(min) }}</span><span>{{ format(max) }}</span></div></div></template>
<style scoped>.drag-slider { gap: 0; min-width: 0; }.drag-slider-heading { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: var(--space-3); align-items: center; }.drag-slider-output { white-space: nowrap; font-variant-numeric: tabular-nums; }.drag-slider-output.changed { color: var(--slider-tone); font-weight: var(--weight-medium); }.drag-slider-track { grid-column: 1 / -1; height: 44px; position: relative; margin-inline: 14px; touch-action: pan-y; }.drag-slider-rail { position: absolute; top: 19px; height: 6px; width: 100%; background: var(--track); border-radius: var(--radius); overflow: hidden; }.drag-slider-rail i { display: block; height: 100%; background: var(--slider-tone); }.drag-slider-thumb { position: absolute; width: 44px; height: 44px; top: 0; transform: translateX(-50%); border: 0; padding: 0; background: none; touch-action: pan-y; cursor: ew-resize; }.drag-slider-thumb::after { content: ''; display: block; width: 18px; height: 18px; border-radius: 50%; background: var(--text); margin: auto; box-shadow: 0 0 0 2px var(--card); }.drag-slider-original { position: absolute; top: 12px; bottom: 12px; width: 1px; background: var(--text); pointer-events: none; }.drag-slider-native { position: absolute !important; width: 1px !important; height: 1px !important; margin: -1px !important; padding: 0 !important; overflow: hidden; clip-path: inset(50%); pointer-events: none; }.drag-slider:focus-within .drag-slider-rail { outline: 1px solid var(--blue); outline-offset: 4px; }.drag-slider-bounds { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--muted); font-size: .65rem; }</style>
