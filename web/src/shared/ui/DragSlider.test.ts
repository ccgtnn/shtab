import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import DragSlider from './DragSlider.vue'
import TimeSlider from './TimeSlider.vue'
const wrappers: { unmount: () => void }[] = []
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks() })
function pointer(node: { dispatchEvent: (event: Event) => boolean }, type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  for (const [key, value] of Object.entries({ clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true })) Object.defineProperty(event, key, { value })
  node.dispatchEvent(event)
}
it('shows an original-value tick and highlighted before/after output only while changed', async () => {
  const w = mount(DragSlider, { props: { modelValue: 3, originalValue: 5, min: 1, max: 10, step: 1, label: 'Оценка А', tone: 'green' } }); wrappers.push(w)
  expect(w.get('output').text()).toBe('5 → 3')
  expect(w.get('output').classes()).toContain('changed')
  expect(w.get('.drag-slider-original').attributes('style')).toContain('44.444')
  await w.setProps({ modelValue: 5 })
  expect(w.find('.drag-slider-original').exists()).toBe(false)
  expect(w.get('output').text()).toBe('5')
})
it('does not change on a tap or swipe over the rail, or a vertical drag starting at the thumb', async () => {
  const w = mount(DragSlider, { props: { modelValue: 5, min: 1, max: 10, step: 1, label: 'Оценка А' } }); wrappers.push(w)
  const rail = w.get('.drag-slider-track').element
  pointer(rail,'pointerdown',10,10); pointer(rail,'pointermove',90,10); pointer(rail,'pointerup',90,10)
  await w.get('.drag-slider-track').trigger('click')
  const thumb = w.get('.drag-slider-thumb').element
  pointer(thumb,'pointerdown',50,20); pointer(thumb,'pointermove',51,70); pointer(thumb,'pointerup',51,70)
  expect(w.emitted('update:modelValue')).toBeUndefined()
  expect(w.get('input').element).toHaveProperty('value','5')
})
it('changes only after a horizontal thumb drag and restores the start on pointer cancellation', async () => {
  const w = mount(DragSlider, { props: { modelValue: 5, originalValue: 5, min: 1, max: 10, step: 1, label: 'Оценка А' } }); wrappers.push(w)
  vi.spyOn(w.get('.drag-slider-track').element,'getBoundingClientRect').mockReturnValue({ x:0, y:0, width:100, height:44, left:0, right:100, top:0, bottom:44, toJSON: () => ({}) })
  const thumb = w.get('.drag-slider-thumb').element
  pointer(thumb,'pointerdown',50,20)
  expect(w.emitted('update:modelValue')).toBeUndefined()
  pointer(thumb,'pointermove',70,21)
  expect(w.emitted('update:modelValue')).toEqual([[7]])
  await w.setProps({ modelValue: 7 })
  pointer(thumb,'pointercancel',70,21)
  expect(w.emitted('update:modelValue')?.at(-1)).toEqual([5])
})
it('formats saved and draft sleep times across midnight', () => {
  const w = mount(TimeSlider, { props: { label: 'Лёг', modelValue: 1470, originalValue: 1380, min: 1260, max: 2160 } }); wrappers.push(w)
  expect(w.get('output').text()).toBe('23:00 → 00:30')
  expect(w.get('input').attributes('step')).toBe('15')
})
