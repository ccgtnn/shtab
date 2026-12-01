import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { overviewRepository } from '@/api'
import OverviewView from './OverviewView.vue'
const fault = vi.hoisted(() => ({ block: '' }))
vi.mock('@/api', async original => ({ ...await original<typeof import('@/api')>(), overviewRepository: { clock: vi.fn(), days: vi.fn(), weight: vi.fn(), averages: vi.fn(), sleep: vi.fn() } }))
vi.mock('./presentation', async original => {
  const actual = await original<typeof import('./presentation')>()
  return { ...actual, calendarCells: (...args: Parameters<typeof actual.calendarCells>) => {
    if (fault.block === 'Календарь') throw new Error('Fictional calendar render failure')
    return actual.calendarCells(...args)
  } }
})
function section(label: string) {
  return defineComponent({ setup: () => () => {
    if (fault.block === label) throw new Error('Fictional block render failure')
    return h('section', { 'data-block': label }, label)
  } })
}
const wrappers: { unmount: () => void }[] = []
beforeEach(() => {
  vi.mocked(overviewRepository.clock).mockResolvedValue({ today: '2025-01-30' })
  vi.mocked(overviewRepository.days).mockResolvedValue([])
  vi.mocked(overviewRepository.weight).mockResolvedValue({ trackerId: null, points: [], target: 80, trendLine: null, trendKgPerWeek: null, forecastDate: null })
})
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); fault.block = ''; vi.clearAllMocks(); localStorage.clear() })
it.each(['Календарь', 'График', 'Сон', 'Вес'])('isolates a %s render error and retries only the affected block', async label => {
  fault.block = label
  const unhandled = vi.fn()
  const w = mount(OverviewView, { global: {
    config: { errorHandler: unhandled },
    stubs: { OverviewHealthChart: section('График'), OverviewSleep: section('Сон'), OverviewWeight: section('Вес'), DayDetail: true },
  } }); wrappers.push(w)
  await flushPromises()
  expect(unhandled).not.toHaveBeenCalled()
  const failed = w.get('.block-error')
  expect(failed.attributes('aria-label')).toBe(label)
  expect(failed.text()).toContain('Не удалось показать блок')
  for (const other of ['График', 'Сон', 'Вес'].filter(other => other !== label)) expect(w.find(`[data-block="${other}"]`).exists()).toBe(true)
  if (label !== 'Календарь') expect(w.find('.overview-calendar').exists()).toBe(true)
  fault.block = ''
  await failed.get('button').trigger('click'); await flushPromises()
  expect(w.find('.block-error').exists()).toBe(false)
  expect(w.find('.overview-calendar').exists()).toBe(true)
  for (const other of ['График', 'Сон', 'Вес']) expect(w.find(`[data-block="${other}"]`).exists()).toBe(true)
  // Block retry must not restart the shared data loader or the calendar.
  expect(overviewRepository.clock).toHaveBeenCalledOnce()
  expect(overviewRepository.weight).toHaveBeenCalledOnce()
})
