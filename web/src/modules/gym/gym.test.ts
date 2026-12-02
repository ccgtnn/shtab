import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authRepository, gymRepository, GymConflictError, type GymSnapshot } from '@/api'
import { draftsFor, writeQueue, LineChart } from '@/shared'
import { useGym } from './useGym'
import GymView from './GymView.vue'
import GymProgress from './GymProgress.vue'
import GymSettingsView from './GymSettingsView.vue'
import { gymRoutes } from './index'
vi.mock('@/api/auth', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => () => {}) } }))
vi.mock('@/api/gym', async importOriginal => ({ ...await importOriginal<Record<string, unknown>>(), gymRepository: { load: vi.fn(), progress: vi.fn(), summary: vi.fn(), execute: vi.fn() } }))
const weighted = '00000000-0000-4000-8000-000000000001', bodyweight = '00000000-0000-4000-8000-000000000005'
const data = (): GymSnapshot => ({ today: '2026-12-02', date: '2026-12-02', version: 0, exercises: [], catalog: [
  { id: weighted, name: 'Жим стоя', kind: 'weighted', sort_order: 1, archived_at: null, previous: { date: '2026-11-30', weight_kg: 37.5, reps: [8, 8, 6] } },
  { id: bodyweight, name: 'Отжимания', kind: 'bodyweight', sort_order: 5, archived_at: null, previous: null },
] })
async function ready(w: ReturnType<typeof mount>) { await flushPromises(); await vi.waitFor(() => expect(w.text()).not.toContain('загрузка…')); await flushPromises() }
async function loaded(h: ReturnType<typeof harness>) { await flushPromises(); await vi.waitFor(() => expect(h.vm.loading.value).toBe(false)); await flushPromises() }
function harness() {
  let vm!: ReturnType<typeof useGym>
  const wrapper = mount(defineComponent({ setup() { vm = useGym(() => undefined); return () => null } }))
  return { wrapper, get vm() { return vm } }
}
async function router() {
  const r = createRouter({ history: createMemoryHistory(), routes: gymRoutes })
  await r.push('/gym'); await r.isReady(); return r
}
beforeEach(async () => {
  vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear(); await writeQueue.clearUser('gym-user'); await writeQueue.clearUser('other')
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'gym-user' })
  vi.mocked(gymRepository.load).mockImplementation(async date => ({ ...data(), date: date ?? data().date }))
  vi.mocked(gymRepository.execute).mockResolvedValue(data())
  vi.mocked(gymRepository.progress).mockResolvedValue({ exercise_id: weighted, unit: 'kg', from: '2026-09-02', to: '2026-12-02', points: [], personal_best: null })
  vi.mocked(gymRepository.summary).mockResolvedValue({ from: '2026-12-01', to: '2026-12-31', workouts: 12, sets: 148, records: 4 })
})
describe('gym screen and drafts', () => {
  it('loads previous weight and reps, bodyweight has no weight control, only saves on button', async () => {
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    expect(w.text()).toContain('Прошлый раз: 37,5 кг · 8 · 8 · 6')
    expect(w.find('[aria-label="Вес: Отжимания"]').exists()).toBe(false)
    await w.get('[aria-label="Добавить подход: Отжимания"]').trigger('click')
    await w.get('[aria-label="Отжимания: подход 1, повторы"]').setValue('15')
    expect(gymRepository.execute).not.toHaveBeenCalled()
    await w.findAll('button').find(b => b.text() === 'Сохранить')!.trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(gymRepository.execute).toHaveBeenCalled())
    await ready(w)
    expect(gymRepository.execute).toHaveBeenCalledWith(expect.objectContaining({ module: 'gym-v1', body: { expected_version: 0, exercises: [{ exercise_id: bodyweight, weight_kg: null, reps: [15] }] } }))
    expect(w.text()).toContain('148'); w.unmount()
  })
  it('edits one precise weight for all sets and uses the saved weight as slider original', async () => {
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 1, exercises: [{ exercise_id: weighted, weight_kg: 40, reps: [8, 8] }] })
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    await w.findAll('button').find(b => b.text() === 'Изменить')!.trigger('click')
    await w.get('[aria-label="Вес: Жим стоя"]').trigger('click')
    expect(w.get('input[type="range"]').attributes('step')).toBe('0.5')
    await w.get('[aria-label="Точный вес: Жим стоя"]').setValue('42.34')
    expect(w.text()).toContain('40 → 42.34')
    await w.findAll('button').find(b => b.text() === 'Сохранить')!.trigger('click')
    await vi.waitFor(() => expect(gymRepository.execute).toHaveBeenCalled())
    expect(vi.mocked(gymRepository.execute).mock.calls[0]![0].body).toEqual({ expected_version: 1, exercises: [{ exercise_id: weighted, weight_kg: 42.34, reps: [8, 8] }] })
    await ready(w); w.unmount()
  })
  it('restores drafts after restart and date change, preserving original version', async () => {
    const h = harness(); await loaded(h)
    h.vm.rows.value[0]!.reps = [8]; h.vm.remember()
    await h.vm.load('2026-12-01'); expect(h.vm.rows.value[0]!.reps).toEqual([])
    await h.vm.load('2026-12-02'); expect(h.vm.rows.value[0]!.reps).toEqual([8]); h.wrapper.unmount()
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 7 })
    const next = harness(); await loaded(next)
    expect(next.vm.rows.value[0]!.reps).toEqual([8]); expect(next.vm.version.value).toBe(0)
    next.vm.cancel(); expect(next.vm.version.value).toBe(7); next.wrapper.unmount()
  })
  it('queues offline once, locks editing and reuses the exact operation after restart', async () => {
    vi.mocked(gymRepository.execute).mockRejectedValue(new Error('offline'))
    const h = harness(); await loaded(h)
    h.vm.rows.value[0]!.reps = [8]; h.vm.remember(); await h.vm.save()
    const op = vi.mocked(gymRepository.execute).mock.calls[0]![0]
    expect(h.vm.pendingId.value).toBe(op.id); expect(h.vm.locked.value).toBe(true)
    await h.vm.save(); expect(await writeQueue.list('gym-user')).toHaveLength(1); h.wrapper.unmount()
    const next = harness(); await loaded(next); expect(next.vm.pendingId.value).toBe(op.id)
    vi.mocked(gymRepository.execute).mockResolvedValue(data())
    await next.vm.flush(); await flushPromises()
    expect(vi.mocked(gymRepository.execute).mock.calls.at(-1)![0]).toEqual(op)
    expect(await writeQueue.list('gym-user')).toHaveLength(0)
    expect(next.vm.pendingId.value).toBeNull(); expect(draftsFor('gym-user').read('gym:2026-12-02', (v): v is object => !!v)).toBeNull()
    next.wrapper.unmount()
  })
  it('keeps local values on conflict and requires explicit rebase before a new save', async () => {
    const h = harness(); await loaded(h)
    h.vm.rows.value[0]!.reps = [9]; h.vm.remember()
    vi.mocked(gymRepository.execute).mockRejectedValue(new GymConflictError())
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 2, exercises: [{ exercise_id: weighted, weight_kg: 40, reps: [7] }] })
    await h.vm.save()
    const first = vi.mocked(gymRepository.execute).mock.calls[0]![0]
    expect(h.vm.failure.value).toBe('conflict'); expect(h.vm.rows.value[0]!.reps).toEqual([9]); expect(h.vm.version.value).toBe(0)
    await h.vm.save(); expect(gymRepository.execute).toHaveBeenCalledTimes(1)
    await h.vm.rebase(); expect(h.vm.version.value).toBe(2)
    vi.mocked(gymRepository.execute).mockResolvedValue(data()); await h.vm.save()
    const second = vi.mocked(gymRepository.execute).mock.calls.at(-1)![0]
    expect(second.id).not.toBe(first.id); expect(second.body.expected_version).toBe(2); h.wrapper.unmount()
  })
  it('preserves draft and explains IndexedDB enqueue failure', async () => {
    const h = harness(); await loaded(h); h.vm.rows.value[0]!.reps = [8]; h.vm.remember()
    const spy = vi.spyOn(writeQueue, 'enqueue').mockRejectedValueOnce(new Error('Хранилище недоступно'))
    await h.vm.save()
    expect(h.vm.error.value).toContain('Хранилище недоступно'); expect(h.vm.pendingId.value).toBeNull(); expect(h.vm.rows.value[0]!.reps).toEqual([8])
    expect(gymRepository.execute).not.toHaveBeenCalled(); spy.mockRestore(); h.wrapper.unmount()
  })
  it('restores offline draft but requires connection without a previous snapshot', async () => {
    const h = harness(); await loaded(h); h.vm.rows.value[0]!.reps = [8]; h.vm.remember(); h.wrapper.unmount()
    vi.mocked(gymRepository.load).mockRejectedValue(new Error('offline'))
    const restored = harness(); await loaded(restored); expect(restored.vm.rows.value[0]!.reps).toEqual([8]); restored.wrapper.unmount()
    localStorage.clear(); const empty = harness(); await loaded(empty); expect(empty.vm.original.value).toBeNull(); expect(empty.vm.error.value).toContain('нужна связь'); empty.wrapper.unmount()
  })
  it('requires confirmation to clear the whole workout', async () => {
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 1, exercises: [{ exercise_id: weighted, weight_kg: 40, reps: [8] }] })
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    await w.findAll('button').find(b => b.text() === 'Снять тренировку')!.trigger('click')
    expect(gymRepository.execute).not.toHaveBeenCalled(); expect(w.find('[role="alertdialog"]').exists()).toBe(true)
    await w.findAll('button').find(b => b.text() === 'Да, снять тренировку')!.trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(gymRepository.execute).toHaveBeenCalled())
    await ready(w)
    expect(gymRepository.execute).toHaveBeenCalledWith(expect.objectContaining({ kind: 'clear_workout', body: { expected_version: 1 } })); w.unmount()
  })
  it('keeps form available when graph and summary fail and can retry the graph', async () => {
    vi.mocked(gymRepository.progress).mockRejectedValueOnce(new Error('График недоступен'))
    vi.mocked(gymRepository.summary).mockRejectedValue(new Error('Сводка недоступна'))
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    expect(w.text()).toContain('График недоступен'); expect(w.text()).toContain('Сводка недоступна')
    expect(w.get('[aria-label="Добавить подход: Отжимания"]').attributes('disabled')).toBeUndefined()
    await w.findComponent(GymProgress).findAll('button').find(b => b.text() === 'Повторить')!.trigger('click'); await flushPromises()
    expect(w.text()).not.toContain('График недоступен'); w.unmount()
  })
  it('renders SQL progress and marks the supplied personal best with a star', async () => {
    vi.mocked(gymRepository.progress).mockResolvedValue({ exercise_id: bodyweight, unit: 'reps', from: '2026-09-02', to: '2026-12-02', points: [{ date: '2026-12-01', value: 15, is_record: true, is_personal_best: true }], personal_best: { date: '2026-12-01', value: 15 } })
    const w = mount(GymProgress, { props: { exerciseId: bodyweight, name: 'Отжимания', revision: 0 }, global: { stubs: { LineChart: { props: ['series'], template: '<div class="chart-stub" />' } } } }); await flushPromises()
    expect(w.text()).toContain('★ 15 повторов'); expect(w.text()).toContain('Максимум повторов')
    const series = w.findComponent(LineChart).props('series')
    expect(series[1]).toMatchObject({ pointStyle: 'star', points: [{ y: 15 }] }); w.unmount()
  })
  it('isolates user drafts', async () => {
    draftsFor('other').save('gym:2026-12-02', { snapshot: data(), rows: [{ exercise_id: weighted, weight_kg: 99, reps: [99] }], version: 8, pendingId: null, failure: null })
    const h = harness(); await loaded(h); expect(h.vm.rows.value[0]!.reps).toEqual([]); expect(h.vm.version.value).toBe(0); h.wrapper.unmount()
  })
  it('adds and archives catalog exercises through explicit online actions', async () => {
    const w = mount(GymSettingsView, { global: { plugins: [await router()] } }); await ready(w)
    await w.get('[aria-label="Новое упражнение"]').setValue('Тяга блока')
    await w.findAll('form').at(-1)!.trigger('submit'); await flushPromises()
    expect(gymRepository.execute).toHaveBeenCalledWith(expect.objectContaining({ date: '', kind: 'add_exercise', body: expect.objectContaining({ name: 'Тяга блока', kind: 'weighted' }) }))
    await w.findAll('button').find(b => b.text() === 'Скрыть')!.trigger('click'); await flushPromises()
    expect(gymRepository.execute).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'set_exercise_archived', body: { id: weighted, archived: true } })); w.unmount()
  })
  it('exposes /gym and keeps old /training links compatible', async () => {
    const r = await router(); await r.push('/training?date=2026-12-01')
    expect(r.currentRoute.value.path).toBe('/gym'); expect(r.currentRoute.value.query.date).toBe('2026-12-01')
  })
})
