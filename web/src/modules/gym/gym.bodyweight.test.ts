import { beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { authRepository, bodyweightRepository, writeService } from '@/api'
import { writeQueue } from '@/shared'
import GymBodyweight from './GymBodyweight.vue'
import GymBodyweightChart from './GymBodyweightChart.vue'
vi.mock('@/api/auth', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => () => {}) } }))
vi.mock('@/api/gym-bodyweight', () => ({ bodyweightRepository: { day: vi.fn(), execute: vi.fn(), history: vi.fn() } }))
beforeEach(async () => {
  vi.restoreAllMocks(); localStorage.clear(); await writeQueue.clearUser('split-user')
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'split-user' })
  vi.mocked(bodyweightRepository.day).mockResolvedValue([{ kind: 'pushups', reps: 20, legacy: 28 }, { kind: 'squats', reps: 0, legacy: 0 }])
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
it('adds once on double click, displays legacy subtotal and corrects only the new part', async () => {
  const submit = vi.spyOn(writeService, 'submit').mockResolvedValue({ pending: false })
  const w = mount(GymBodyweight, { props: { date: '2026-12-01', today: '2026-12-09' } }); await vi.waitFor(() => expect(w.findAll('.bodyweight-total')).toHaveLength(2))
  expect(w.text()).toContain('из них 28 в тренировке')
  await w.findAll('input')[0]!.setValue(15)
  const add = w.findAll('button').find(b => b.text() === 'Добавить')!
  await Promise.all([add.trigger('click'), add.trigger('click')]); await flushPromises()
  expect(submit).toHaveBeenCalledTimes(1)
  expect(w.get('.bodyweight-total').text()).toBe('63')
  await new Promise(resolve => globalThis.setTimeout(resolve, 420))
  await w.get('.bodyweight-total').trigger('click'); await w.findAll('input')[0]!.setValue(0)
  await w.findAll('button').find(b => b.text() === 'Исправить')!.trigger('click'); await flushPromises()
  expect(submit).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'set', body: { exercise: 'pushups', reps: 0 } }))
  expect(w.get('.bodyweight-total').text()).toBe('28'); w.unmount()
})
it('keeps an offline operation in the real queue and updates the number immediately', async () => {
  vi.mocked(bodyweightRepository.execute).mockRejectedValue(new Error('offline'))
  const w = mount(GymBodyweight, { props: { date: '2026-12-01', today: '2026-12-09' } }); await vi.waitFor(() => expect(w.findAll('.bodyweight-total')).toHaveLength(2))
  await w.findAll('button').find(b => b.text() === 'Добавить')!.trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(w.text()).toContain('Отправлю при связи'))
  expect(w.get('.bodyweight-total').text()).toBe('68')
  expect(await writeQueue.list('split-user')).toHaveLength(1); w.unmount()
})
it('opens the chart at the full SQL period and resets on changing aggregation', async () => {
  vi.mocked(bodyweightRepository.history).mockResolvedValue({ points: [{ date: '2025-01-01', value: 5 }, { date: '2025-02-01', value: 0 }, { date: '2025-03-01', value: 10 }], total: 15, average: 5, best: 10 })
  const w = mount(GymBodyweightChart, { props: { kind: 'pushups', name: 'Отжимания' }, global: { stubs: { LineChart: true } } }); await flushPromises()
  const slider = w.findComponent({ name: 'RangeSlider' })
  expect(slider.props('modelValue')).toEqual([0, 2])
  slider.vm.$emit('update:modelValue', [1, 2]); await flushPromises()
  await w.findAll('button').find(b => b.text() === 'Месяцы')!.trigger('click'); await flushPromises()
  expect(w.findComponent({ name: 'RangeSlider' }).props('modelValue')).toEqual([0, 2]); w.unmount()
})
