<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { clampRange, type SliderRange } from './range'
const props = defineProps<{ modelValue: SliderRange; min: number; max: number; label: string; formatValue?: (value: number) => string }>()
const emit = defineEmits<{ 'update:modelValue': [value: SliderRange]; reset: [] }>()
const track = ref<HTMLElement>()
const natives = ref<HTMLInputElement[]>([])
const value = computed(() => clampRange(props.modelValue, props.min, props.max))
const gap = computed(() => Math.min(1, Math.max(0, props.max - props.min)))
const disabled = computed(() => props.max <= props.min)
const display = (n: number) => props.formatValue?.(n) ?? String(n)
const position = (n: number) => disabled.value ? 50 : (n - props.min) / (props.max - props.min) * 100
let gesture: { pointer: number; index: 0 | 1; x: number; y: number; value: SliderRange; horizontal: boolean } | null = null
let tap: { time: number; x: number; y: number } | null = null
let touch: { pointer: number; x: number; y: number; moved: boolean } | null = null
function change(index: 0 | 1, next: number) {
  if (!Number.isFinite(next)) return
  const result: SliderRange = [...value.value]
  result[index] = index === 0 ? Math.min(next, result[1] - gap.value) : Math.max(next, result[0] + gap.value)
  emit('update:modelValue', clampRange(result, props.min, props.max))
}
function down(event: PointerEvent, index: 0 | 1) {
  if (disabled.value || event.button !== 0 || !event.isPrimary) return
  gesture = { pointer: event.pointerId, index, x: event.clientX, y: event.clientY, value: [...value.value], horizontal: false }
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  natives.value[index]?.focus({ preventScroll: true })
}
function move(event: PointerEvent) {
  if (!gesture || event.pointerId !== gesture.pointer) return
  const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y
  if (!gesture.horizontal) {
    if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { gesture = null; return }
    if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return
    gesture.horizontal = true
  }
  if (event.cancelable) event.preventDefault()
  const width = track.value?.getBoundingClientRect().width ?? 0
  if (width) change(gesture.index, gesture.value[gesture.index] + Math.round(dx / width * (props.max - props.min)))
}
function end(event: PointerEvent) {
  if (gesture?.pointer === event.pointerId) gesture = null
  const element = event.currentTarget as HTMLElement
  if (element.hasPointerCapture?.(event.pointerId)) element.releasePointerCapture(event.pointerId)
}
function cancel() {
  if (gesture?.horizontal) emit('update:modelValue', clampRange(gesture.value, props.min, props.max))
  gesture = null; touch = null; tap = null
}
function lost() { if (gesture) cancel() }
function reset() { emit('update:modelValue', [props.min, Math.max(props.min, props.max)]); emit('reset'); tap = null }
function touchDown(event: PointerEvent) {
  if (event.pointerType !== 'touch' || !event.isPrimary) return
  touch = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
}
function touchMove(event: PointerEvent) {
  if (touch?.pointer === event.pointerId && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 6) touch.moved = true
}
function touchUp(event: PointerEvent) {
  if (!touch || event.pointerId !== touch.pointer) return
  const now = Date.now()
  if (touch.moved) tap = null
  else if (tap && now - tap.time < 350 && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 24) reset()
  else tap = { time: now, x: event.clientX, y: event.clientY }
  touch = null
}
watch(() => [props.min, props.max], () => { gesture = null; touch = null; tap = null })
</script>
<template>
  <div class="field range-slider" role="group" :aria-label="label">
    <div class="range-heading"><span>{{ label }}</span><button type="button" class="text-button" @click="reset">весь период</button></div>
    <div class="range-values"><output>{{ display(value[0]) }}</output><output>{{ display(value[1]) }}</output></div>
    <input v-for="index in [0, 1] as const" :key="index" ref="natives" class="sr-only" type="range" :aria-label="`${label}: ${index === 0 ? 'начало' : 'конец'}`" :min="index === 0 ? min : value[0] + gap" :max="index === 0 ? value[1] - gap : max" step="1" :value="value[index]" :disabled="disabled" :aria-valuetext="display(value[index])" @input="change(index, Number(($event.target as HTMLInputElement).value))" />
    <div ref="track" class="range-track" @dblclick.prevent="reset" @pointerdown.capture="touchDown" @pointermove.capture="touchMove" @pointerup.capture="touchUp" @pointercancel="cancel">
      <div class="range-rail"><i :style="{ left: `${position(value[0])}%`, width: `${position(value[1]) - position(value[0])}%` }" /></div>
      <button v-for="index in [0, 1] as const" :key="index" type="button" class="range-thumb" :class="{ 'range-thumb-end': index === 1 }" :style="{ left: `${position(value[index])}%` }" :disabled="disabled" tabindex="-1" aria-hidden="true" @pointerdown="down($event, index)" @pointermove="move" @pointerup="end" @pointercancel="cancel" @lostpointercapture="lost" @click.stop.prevent />
    </div>
  </div>
</template>
<style scoped>
.range-slider {
  gap: 0;
  min-width: 0;
  margin-block: var(--space-3);
}
.range-heading, .range-values {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
}
.range-values {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.range-track {
  position: relative;
  height: 44px;
  margin-inline: 22px;
  touch-action: pan-y;
}
.range-rail {
  position: absolute;
  top: 19px;
  height: 6px;
  width: 100%;
  border-radius: var(--radius);
  background: var(--track);
  overflow: hidden;
}
.range-rail i {
  position: absolute;
  height: 100%;
  background: var(--blue);
}
.range-thumb {
  position: absolute;
  top: 0;
  width: 44px;
  height: 44px;
  transform: translateX(-100%);
  border: 0;
  padding: 0;
  background: none;
  cursor: ew-resize;
  touch-action: pan-y;
}
.range-thumb-end {
  transform: none;
}
.range-thumb::after {
  content: '';
  display: block;
  width: 18px;
  height: 18px;
  margin-left: auto;
  margin-right: -9px;
  border-radius: 50%;
  background: var(--text);
  box-shadow: 0 0 0 2px var(--card);
}
.range-thumb-end::after {
  margin-left: -9px;
  margin-right: auto;
}
.range-slider:focus-within .range-rail {
  outline: 1px solid var(--blue);
  outline-offset: 4px;
}


</style>
