import { beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { gymRepository } from '@/api'
import GymWeek from './GymWeek.vue'
vi.mock('@/api/gym', () => ({gymRepository:{days:vi.fn()}}))
beforeEach(() => { vi.mocked(gymRepository.days).mockReset() })
it('splits a week across months and marks both recorded dates accessibly', async () => {
  vi.mocked(gymRepository.days).mockImplementation(async from => [{date:from,sets:4,exercises:1}])
  const w = mount(GymWeek,{props:{date:'2026-12-01',today:'2026-12-09',disabled:false,revision:0}})
  await flushPromises()
  expect(gymRepository.days).toHaveBeenCalledWith('2026-11-30','2026-11-30')
  expect(gymRepository.days).toHaveBeenCalledWith('2026-12-01','2026-12-06')
  expect(w.findAll('.recorded')).toHaveLength(2)
  expect(w.get('[aria-pressed=true]').attributes('aria-label')).toContain('есть запись')
  w.unmount()
})
it('refreshes marks after a workout revision and tolerates marker failures', async () => {
  vi.mocked(gymRepository.days).mockResolvedValue([])
  const w = mount(GymWeek,{props:{date:'2026-12-09',today:'2026-12-09',disabled:false,revision:0}})
  await flushPromises(); expect(w.find('.recorded').exists()).toBe(false)
  vi.mocked(gymRepository.days).mockResolvedValue([{date:'2026-12-09',sets:4,exercises:1}])
  await w.setProps({revision:1}); await flushPromises()
  expect(w.get('.recorded').attributes('aria-label')).toContain('есть запись')
  vi.mocked(gymRepository.days).mockRejectedValue(new Error('offline'))
  await w.setProps({revision:2}); await flushPromises()
  expect(w.findAll('button')).toHaveLength(7)
  await w.findAll('button')[0]!.trigger('click')
  expect(w.emitted('select')).toEqual([['2026-12-07']]);w.unmount()
})
