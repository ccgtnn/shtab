import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import RangeSlider from './RangeSlider.vue'
import { clampRange } from './range'
const wrappers: { unmount: () => void }[] = []
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks() })
function slider(value: [number, number] = [2, 8]) {
  const w = mount(RangeSlider, { props: { modelValue: value, min: 0, max: 10, label: 'Масштаб А' } })
  wrappers.push(w)
  vi.spyOn(w.get('.range-track').element, 'getBoundingClientRect').mockReturnValue({ width: 100 } as DOMRect)
  return w
}
function pointer(node: Element, type: string, x: number, y = 20, touch = false) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  for (const [key, value] of Object.entries({ clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true, pointerType: touch ? 'touch' : 'mouse' })) Object.defineProperty(event, key, { value })
  node.dispatchEvent(event)
}
it('clamps reversed/out-of-period ranges, missing coordinates and a single-day period', () => {
  expect(clampRange([-20, 999], 0, 10)).toEqual([0, 10])
  expect(clampRange([8, 2], 0, 10)).toEqual([2, 8])
  expect(clampRange([NaN, Infinity], 0, 10)).toEqual([0, 10])
  expect(clampRange([10, 10], 0, 10)).toEqual([9, 10])
  expect(clampRange([2, 8], 5, 5)).toEqual([5, 5])
})
it('moves only the grabbed handle and prevents crossing or leaving the period', async () => {
  const w = slider()
  const [start, end] = w.findAll('.range-thumb')
  pointer(start!.element, 'pointerdown', 20)
  pointer(start!.element, 'pointermove', -999)
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([[0, 8]])
  pointer(start!.element, 'pointerup', -999)
  pointer(end!.element, 'pointerdown', 80)
  pointer(end!.element, 'pointermove', 999)
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([[2, 10]])
  pointer(end!.element, 'pointerup', 999)
  pointer(start!.element, 'pointerdown', 20)
  pointer(start!.element, 'pointermove', 999)
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([[7, 8]])
  pointer(start!.element, 'pointerup', 999)
  await w.findAll('input')[1]!.setValue('0')
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([[2, 3]])
})
it('preserves scrolling and ignores rail gestures or a vertical drag on a handle', () => {
  const w = slider(), rail = w.get('.range-track').element
  pointer(rail, 'pointerdown', 20); pointer(rail, 'pointermove', 80); pointer(rail, 'pointerup', 80)
  const start = w.findAll('.range-thumb')[0]!.element
  pointer(start, 'pointerdown', 20); pointer(start, 'pointermove', 21, 80); pointer(start, 'pointerup', 21, 80)
  expect(w.emitted('update:modelValue')).toBeUndefined()
})
it('restores a cancelled drag and discards a gesture when period bounds change', async () => {
  const w = slider(), start = w.findAll('.range-thumb')[0]!.element
  pointer(start, 'pointerdown', 20); pointer(start, 'pointermove', 40)
  await w.setProps({ modelValue: [4, 8] })
  pointer(start, 'pointercancel', 40)
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([[2, 8]])
  pointer(start, 'pointerdown', 40)
  await w.setProps({ min: 5, max: 7 })
  const count = w.emitted('update:modelValue')?.length
  pointer(start, 'pointermove', 90)
  expect(w.emitted('update:modelValue')).toHaveLength(count!)
  expect(w.findAll('input').map(input => (input.element as HTMLInputElement).value)).toEqual(['5', '7'])
})
it('resets via the full-period button, double-click and a touch double tap', async () => {
  const w = slider(), rail = w.get('.range-track')
  await w.get('.range-heading button').trigger('click')
  await rail.trigger('dblclick')
  pointer(rail.element, 'pointerdown', 50, 20, true); pointer(rail.element, 'pointerup', 50, 20, true)
  pointer(rail.element, 'pointerdown', 50, 20, true); pointer(rail.element, 'pointerup', 50, 20, true)
  expect(w.emitted('reset')).toHaveLength(3)
  expect(w.emitted('update:modelValue')).toEqual([[[0, 10]], [[0, 10]], [[0, 10]]])
})
it('never treats a scrolling swipe as one of the taps for reset', () => {
  const w = slider(), rail = w.get('.range-track').element
  pointer(rail, 'pointerdown', 50, 20, true); pointer(rail, 'pointerup', 50, 20, true)
  pointer(rail, 'pointerdown', 50, 20, true); pointer(rail, 'pointermove', 50, 80, true); pointer(rail, 'pointerup', 50, 80, true)
  expect(w.emitted('reset')).toBeUndefined()
})

it('renders disabled loading coordinates before dates exist', () => {
  const w = mount(RangeSlider, { props: { modelValue: [0, 0], min: 0, max: 0, label: 'Загрузка масштаба' } })
  wrappers.push(w)
  expect(w.findAll('input').every(input => input.attributes('disabled') !== undefined)).toBe(true)
  expect(w.findAll('.range-thumb').every(input => input.attributes('disabled') !== undefined)).toBe(true)
  expect(w.html()).not.toContain('NaN')
})
