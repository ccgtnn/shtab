import { computed, shallowRef, watch, type Ref } from 'vue'
import { clampRange, type SliderRange } from '../ui/range'
export function useChartWindow(bounds: Ref<SliderRange>, initial: Ref<SliderRange> = bounds) {
  const chosen = shallowRef<SliderRange>([...initial.value])
  const range = computed({
    get: () => clampRange(chosen.value, bounds.value[0], bounds.value[1]),
    set: (value: SliderRange) => { chosen.value = clampRange(value, bounds.value[0], bounds.value[1]) },
  })
  watch([() => bounds.value[0], () => bounds.value[1], () => initial.value[0], () => initial.value[1]], () => {
    chosen.value = clampRange(initial.value, bounds.value[0], bounds.value[1])
  })
  return range
}
