import { beforeAll, beforeEach, expect, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authRepository, gymRepository, type GymSnapshot } from '@/api'
import { writeQueue } from '@/shared'
import { useGym } from '../useGym'
import { gymRoutes } from '../index'

export const weighted = '00000000-0000-4000-8000-000000000001', bodyweight = '00000000-0000-4000-8000-000000000006'
export const data = (): GymSnapshot => ({ today: '2026-12-02', date: '2026-12-02', version: 0, exercises: [], catalog: [
  { id: weighted, name: 'Жим стоя', kind: 'weighted', sort_order: 1, archived_at: null, previous: { date: '2026-11-30', weight_kg: 37.5, reps: [8, 8, 6] } },
  { id: bodyweight, name: 'Отжимания', kind: 'bodyweight', sort_order: 5, archived_at: null, previous: null },
] })
export async function ready(w: ReturnType<typeof mount>) { await flushPromises(); await vi.waitFor(() => expect(w.text()).not.toContain('загрузка…')); await flushPromises() }
export async function loaded(h: ReturnType<typeof harness>) { await flushPromises(); await vi.waitFor(() => expect(h.vm.loading.value).toBe(false)); await flushPromises() }
export function harness() {
  let vm!: ReturnType<typeof useGym>
  const wrapper = mount(defineComponent({ setup() { vm = useGym(() => undefined); return () => null } }))
  return { wrapper, get vm() { return vm } }
}
export async function router() {
  const r = createRouter({ history: createMemoryHistory(), routes: gymRoutes })
  await r.push('/gym/barbell'); await r.isReady(); return r
}

export function registerGymTests() {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
  })
  beforeEach(async () => {
    vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear(); await writeQueue.clearUser('gym-user'); await writeQueue.clearUser('other')
    vi.mocked(authRepository.session).mockResolvedValue({ userId: 'gym-user' })
    if (vi.isMockFunction(gymRepository.days)) vi.mocked(gymRepository.days).mockResolvedValue([])
    vi.mocked(gymRepository.load).mockImplementation(async date => ({ ...data(), date: date ?? data().date }))
    vi.mocked(gymRepository.execute).mockResolvedValue(data())
    vi.mocked(gymRepository.progress).mockResolvedValue({ exercise_id: weighted, unit: 'kg', from: '2026-09-02', to: '2026-12-02', points: [], personal_best: null })
    vi.mocked(gymRepository.volume).mockResolvedValue([])
    vi.mocked(gymRepository.summary).mockResolvedValue({ from: '2026-12-01', to: '2026-12-31', workouts: 12, sets: 148, records: 4 })
  })
}
