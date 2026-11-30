import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import Card from './Card.vue'
import Button from './Button.vue'
import Chip from './Chip.vue'
import Toggle from './Toggle.vue'
import TimeSlider from './TimeSlider.vue'
import ScaleSlider from './ScaleSlider.vue'
import ProgressRing from './ProgressRing.vue'
import Bar from './Bar.vue'
import Sheet from './Sheet.vue'
import Toast from './Toast.vue'
import BottomNav from './BottomNav.vue'
import SideNav from './SideNav.vue'
import EmptyState from './EmptyState.vue'

describe('UI contracts', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = vi.fn(function(this: HTMLDialogElement) { this.open = true })
    HTMLDialogElement.prototype.close = vi.fn(function(this: HTMLDialogElement) { this.open = false })
  })
  it('Card renders its heading and content', () => {
    const w = mount(Card, { props: { title: 'Пример' }, slots: { default: 'Текст' } })
    expect(w.get('h2').text()).toBe('Пример'); expect(w.text()).toContain('Текст')
  })
  it('Button defaults to a non-submitting button and respects disabled', async () => {
    const w = mount(Button, { props: { disabled: true }, slots: { default: 'Действие' } })
    await w.trigger('click'); expect(w.attributes('type')).toBe('button'); expect(w.emitted('click')).toBeUndefined()
  })
  it('Chip uses theme tokens', () => {
    expect(mount(Chip, { props: { tone: 'red' }, slots: { default: 'Пример' } }).attributes('style')).toContain('var(--red)')
  })
  it('Toggle emits boolean changes', async () => {
    const w = mount(Toggle, { props: { label: 'Привычка Б', modelValue: false } })
    await w.get('input').setValue(true); expect(w.emitted('update:modelValue')).toEqual([[true]])
  })
  it('TimeSlider uses a 15-minute step and emits minutes', async () => {
    const w = mount(TimeSlider, { props: { label: 'Время', modelValue: 1380 } })
    expect(w.get('output').text()).toBe('23:00'); expect(w.get('input').attributes('step')).toBe('15')
    await w.get('input').setValue('75'); expect(w.emitted('update:modelValue')?.[0]).toEqual([75])
  })
  it('ScaleSlider exposes range 1–10 and selected theme color', async () => {
    const w = mount(ScaleSlider, { props: { label: 'Оценка', modelValue: 4, tone: 'green' } })
    expect(w.get('input').attributes()).toMatchObject({ min: '1', max: '10' })
    expect(w.get('input').attributes('style')).toContain('var(--green)')
    await w.get('input').setValue('7'); expect(w.emitted('update:modelValue')?.[0]).toEqual([7])
  })
  it('ProgressRing clamps visual and accessible percentages', () => {
    const w = mount(ProgressRing, { props: { label: 'Пример', value: 150 } })
    expect(w.attributes('aria-valuenow')).toBe('100'); expect(w.text()).toBe('100%')
  })
  it('Bar renders an average marker and accessible values', () => {
    const w = mount(Bar, { props: { label: 'Пример', value: 70, average: 40 } })
    expect(w.get('i').attributes('style')).toContain('40%'); expect(w.get('[role=meter]').attributes('aria-valuenow')).toBe('70')
  })
  it('Sheet opens a modal and emits close on Escape', async () => {
    const w = mount(Sheet, { props: { open: true, title: 'Пример' } })
    await w.vm.$nextTick(); expect(w.get('dialog').element.open).toBe(true)
    await w.get('dialog').trigger('cancel'); expect(w.emitted('close')).toHaveLength(1); w.unmount()
  })
  it('Toast announces its message and can be dismissed', async () => {
    const w = mount(Toast, { props: { message: 'Готово' } })
    expect(w.attributes('role')).toBe('status'); await w.get('button').trigger('click'); expect(w.emitted('close')).toHaveLength(1)
  })
  for (const [name, component] of [['BottomNav', BottomNav], ['SideNav', SideNav]] as const) {
    it(`${name} renders navigation links`, async () => {
      const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/today', component: { template: '<div />' } }] })
      await router.push('/today')
      const w = mount(component, { props: { items: [{ to: '/today', label: 'Сегодня', icon: '◷' }] }, global: { plugins: [router] } })
      expect(w.get('a').attributes('aria-current')).toBe('page'); expect(w.text()).toContain('Сегодня')
    })
  }
  it('EmptyState renders explanatory content', () => {
    const w = mount(EmptyState, { props: { title: 'Нет записей', description: 'Пример' } })
    expect(w.get('h2').text()).toBe('Нет записей'); expect(w.text()).toContain('Пример')
  })
})
