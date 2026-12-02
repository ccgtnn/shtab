import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { authRepository, gymRepository, GymConflictError, type GymSnapshot } from '@/api'
import { draftsFor, writeQueue, LineChart } from '@/shared'
import { useGym } from './useGym'
import GymView from './GymView.vue'
import GymProgress from './GymProgress.vue'
import GymVolume from './GymVolume.vue'
import GymSettingsView from './GymSettingsView.vue'
import { gymRoutes } from './index'
vi.mock('@/api/auth', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => () => {}) } }))
vi.mock('@/api/gym', async importOriginal => ({ ...await importOriginal<Record<string, unknown>>(), gymRepository: { load: vi.fn(), progress: vi.fn(), volume: vi.fn(), summary: vi.fn(), execute: vi.fn() } }))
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
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
beforeEach(async () => {
  vi.restoreAllMocks(); vi.clearAllMocks(); localStorage.clear(); await writeQueue.clearUser('gym-user'); await writeQueue.clearUser('other')
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'gym-user' })
  vi.mocked(gymRepository.load).mockImplementation(async date => ({ ...data(), date: date ?? data().date }))
  vi.mocked(gymRepository.execute).mockResolvedValue(data())
  vi.mocked(gymRepository.progress).mockResolvedValue({ exercise_id: weighted, unit: 'kg', from: '2026-09-02', to: '2026-12-02', points: [], personal_best: null })
  vi.mocked(gymRepository.volume).mockResolvedValue([])
  vi.mocked(gymRepository.summary).mockResolvedValue({ from: '2026-12-01', to: '2026-12-31', workouts: 12, sets: 148, records: 4 })
})
describe('gym screen and drafts', () => {
  it('edits reps on tap, skips empty exercises on save and hides weight for push-ups', async () => {
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    expect(w.text()).toContain('Прошлый раз: 37,5 кг · 8 · 8 · 6')
    expect(w.find('[aria-label="Вес: Отжимания"]').exists()).toBe(false)
    const weight = w.get('[aria-label="Вес: Жим стоя"]')
    await weight.trigger('click')
    await w.get('[aria-label="Точный вес: Жим стоя"]').setValue('')
    await weight.trigger('click')
    expect(weight.text()).toBe('вес')
    expect(w.find('[role="alert"]').exists()).toBe(false)
    await w.get('[aria-label="Добавить подход: Отжимания"]').trigger('click')
    const chip = w.get('[aria-label="Изменить повторы: Отжимания, подход 1"]')
    expect(chip.text()).toBe('8')
    await chip.trigger('click')
    const sheet = w.get('dialog[open][aria-label="Подход 1"]')
    const input = sheet.get<HTMLInputElement>('[aria-label="Отжимания: подход 1, повторы"]')
    await sheet.get('[aria-label="Добавить повтор"]').trigger('click')
    expect(input.element.value).toBe('9')
    await sheet.get('[aria-label="Убавить повтор"]').trigger('click')
    expect(input.attributes()).toMatchObject({ min: '1', max: '999', step: '1', inputmode: 'numeric' })
    expect(input.element.value).toBe('8')
    await input.setValue('1000')
    expect(sheet.get('button[type=submit]').attributes('disabled')).toBeDefined()
    await input.setValue('15')
    await sheet.get('form').trigger('submit')
    await flushPromises()
    expect(w.find('dialog[open]').exists()).toBe(false)
    expect(w.get('[aria-label="Изменить повторы: Отжимания, подход 1"]').text()).toBe('15')
    expect(gymRepository.execute).not.toHaveBeenCalled()
    await w.findAll('button').find(b => b.text() === 'Сохранить')!.trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(gymRepository.execute).toHaveBeenCalled())
    await ready(w)
    expect(gymRepository.execute).toHaveBeenCalledWith(expect.objectContaining({ module: 'gym-v1', body: { expected_version: 0, exercises: [{ exercise_id: bodyweight, weight_kg: null, reps: [15] }] } }))
    expect(w.text()).toContain('148')
    expect(gymRepository.progress).toHaveBeenCalledTimes(4)
    expect(gymRepository.volume).toHaveBeenCalledTimes(2)
    w.unmount()
  })
  it('edits one precise weight for all sets and uses the saved weight as slider original', async () => {
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 1, exercises: [{ exercise_id: weighted, weight_kg: 40, reps: [8, 8] }] })
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    await w.findAll('button').find(b => b.text() === 'Изменить')!.trigger('click')
    const weightChip = w.get('[aria-label="Вес: Жим стоя"]')
    expect(weightChip.text()).toBe('40 кг')
    expect(w.find('input[type="range"]').exists()).toBe(false)
    await weightChip.trigger('click')
    expect(w.get('input[type="range"]').attributes()).toMatchObject({ step: '0.5', min: '0', max: '200' })
    expect(w.text()).not.toContain('Вес: Жим стоя, кг')
    await weightChip.trigger('click')
    expect(w.find('input[type="range"]').exists()).toBe(false)
    await weightChip.trigger('click')
    await w.get('[aria-label="Точный вес: Жим стоя"]').setValue('42.34')
    expect(w.text()).toContain('40 → 42,34')
    await w.findAll('button').find(b => b.text() === 'Готово')!.trigger('click')
    expect(w.find('input[type="range"]').exists()).toBe(false)
    expect(weightChip.text()).toBe('42,34 кг')
    await w.findAll('button').find(b => b.text() === 'Сохранить')!.trigger('click')
    await vi.waitFor(() => expect(gymRepository.execute).toHaveBeenCalled())
    expect(vi.mocked(gymRepository.execute).mock.calls[0]![0].body).toEqual({ expected_version: 1, exercises: [{ exercise_id: weighted, weight_kg: 42.34, reps: [8, 8] }] })
    await ready(w); w.unmount()
  })
  it('uses the last historical reps, then the last reps entered today, and removes a set', async () => {
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    const add = w.get('[aria-label="Добавить подход: Жим стоя"]')
    await add.trigger('click')
    const first = w.get('[aria-label="Изменить повторы: Жим стоя, подход 1"]')
    expect(first.text()).toBe('6')
    await first.trigger('click')
    await w.get('[aria-label="Жим стоя: подход 1, повторы"]').setValue('11')
    await w.get('dialog[open] form').trigger('submit')
    await add.trigger('click')
    expect(w.get('[aria-label="Изменить повторы: Жим стоя, подход 2"]').text()).toBe('11')
    await first.trigger('click')
    await w.get('dialog[open]').findAll('button').find(button => button.text() === 'Удалить подход')!.trigger('click')
    expect(w.get('[aria-label="Изменить повторы: Жим стоя, подход 1"]').text()).toBe('11')
    expect(w.find('[aria-label="Изменить повторы: Жим стоя, подход 2"]').exists()).toBe(false)
    w.unmount()
  })
  it('rejects a workout without sets and names the exercise with missing weight', async () => {
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    const save = w.findAll('button').find(b => b.text() === 'Сохранить')!
    await save.trigger('click')
    expect(w.get('[role="alert"]').text()).toContain('Добавьте хотя бы один подход')
    await w.get('[aria-label="Добавить подход: Жим стоя"]').trigger('click')
    const weight = w.get('[aria-label="Вес: Жим стоя"]')
    await weight.trigger('click')
    await w.get('[aria-label="Точный вес: Жим стоя"]').setValue('')
    expect(weight.text()).toBe('вес')
    await save.trigger('click')
    expect(w.get('[role="alert"]').text()).toContain('Жим стоя: укажите вес')
    expect(gymRepository.execute).not.toHaveBeenCalled()
    w.unmount()
  })
  it('validates invalid reps restored from an older draft', async () => {
    const h = harness(); await loaded(h)
    h.vm.rows.value[0]!.reps = [1000]; h.vm.remember(); h.wrapper.unmount()
    const restored = harness(); await loaded(restored)
    await restored.vm.save()
    expect(restored.vm.error.value).toContain('Жим стоя: до 50 подходов, повторы')
    expect(gymRepository.execute).not.toHaveBeenCalled()
    restored.wrapper.unmount()
  })
  it('colors set badges by position, keeps the add button in the header and dismisses edits on backdrop tap', async () => {
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    const add = w.get('.gym-exercise-heading [aria-label="Добавить подход: Жим стоя"]')
    for (let i = 0; i < 6; i++) await add.trigger('click')
    const badges = w.findAll('.gym-set')
    expect(badges.map(badge => badge.attributes('data-tone'))).toEqual(['blue', 'blue-purple', 'purple', 'purple-red', 'red', 'red'])
    await badges[0]!.trigger('click')
    await w.get('dialog[open] input').setValue('25')
    await w.get('dialog[open]').trigger('click')
    await flushPromises()
    expect(w.find('dialog[open]').exists()).toBe(false)
    expect(badges[0]!.text()).toBe('6')
    w.unmount()
  })
  it('cycles through the ordered progress catalog by swiping horizontally, preserving vertical scroll', async () => {
    const third = { ...data().catalog[0]!, id: 'third', sort_order: 3, name: 'Тяга' }
    const catalog = [...data().catalog, third, { ...third, id: 'archived', archived_at: '2026-11-01' }]
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), catalog })
    let resolve!: (value: Awaited<ReturnType<typeof gymRepository.progress>>) => void
    const pending = new Promise<Awaited<ReturnType<typeof gymRepository.progress>>>(done => { resolve = done })
    vi.mocked(gymRepository.progress).mockReturnValue(pending)
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    const card = w.get('.gym-progress')
    expect(vi.mocked(gymRepository.progress).mock.calls.map(([id]) => id)).toEqual([weighted, third.id, bodyweight])
    resolve({ exercise_id: weighted, unit: 'kg', from: '2026-09-02', to: '2026-12-02', points: [], personal_best: null })
    await flushPromises()
    async function swipe(x: number, y: number) {
      await card.trigger('touchstart', { touches: [{ identifier: 1, clientX: 120, clientY: 100 }] })
      await card.trigger('touchend', { touches: [], changedTouches: [{ identifier: 1, clientX: x, clientY: y }] })
    }
    expect(w.findAll('.gym-progress-dots button').map(button => button.attributes('aria-label'))).toEqual(['Жим стоя', 'Тяга', 'Отжимания'])
    await swipe(50, 230)
    expect(w.get('.gym-progress-dots [aria-current]').attributes('aria-label')).toBe('Жим стоя')
    await swipe(50, 105)
    expect(w.get('.gym-progress-dots [aria-current]').attributes('aria-label')).toBe('Тяга')
    expect(card.find('[role=status]').exists()).toBe(false)
    await swipe(195, 105)
    await swipe(195, 105)
    expect(w.get('.gym-progress-dots [aria-current]').attributes('aria-label')).toBe('Отжимания')
    await swipe(50, 105)
    expect(w.get('.gym-progress-dots [aria-current]').attributes('aria-label')).toBe('Жим стоя')
    expect(card.find('[role=status]').exists()).toBe(false)
    expect(gymRepository.progress).toHaveBeenCalledTimes(3)
    w.unmount()
  })
  it('opens the date picker and selects a past date', async () => {
    const r = await router()
    const w = mount(RouterView, { global: { plugins: [r] } }); await ready(w)
    const button = w.get('[aria-label="Выбрать дату тренировки"]')
    const input = w.get('input[type="date"]')
    const showPicker = vi.fn()
    Object.defineProperty(input.element, 'showPicker', { value: showPicker })
    expect(button.text()).toBe('02.12.2026')
    expect(input.attributes('max')).toBe('2026-12-02')
    await button.trigger('click')
    expect(showPicker).toHaveBeenCalledOnce()
    await input.setValue('2026-12-01')
    await ready(w)
    expect(gymRepository.load).toHaveBeenLastCalledWith('2026-12-01')
    expect(button.text()).toBe('01.12.2026')
    expect(gymRepository.progress).toHaveBeenCalledTimes(2)
    expect(gymRepository.volume).toHaveBeenCalledOnce()
    w.unmount()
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
    const w = mount(GymProgress, { props: { exerciseIds: [bodyweight], exerciseId: bodyweight, name: 'Отжимания', revision: 0 }, global: { stubs: { LineChart: { props: ['series', 'labels'], template: '<div class="chart-stub" />' } } } }); await flushPromises()
    expect(w.text()).toContain('★ 15 повторов'); expect(w.text()).toContain('Максимум повторов')
    expect(w.findComponent(LineChart).props('labels')).toMatchObject([{ day: '2026-12-01', tooltipTitle: '01.12.2026' }])
    const series = w.findComponent(LineChart).props('series')
    expect(series[1]).toMatchObject({ pointStyle: 'star', points: [{ y: 15 }] }); w.unmount()
  })
  it('shows separate volume lines, dashed reps on the right axis, and zooms via the shared slider', async () => {
    const another = { ...data().catalog[0]!, id: 'another', name: 'Тяга', sort_order: 2 }
    vi.mocked(gymRepository.volume).mockResolvedValue([
      { date: '2026-12-01', exercise_id: weighted, volume_kg: 175, reps: 14, sets: 2 },
      { date: '2026-12-02', exercise_id: another.id, volume_kg: 52.5, reps: 7, sets: 1 },
      { date: '2026-12-02', exercise_id: bodyweight, volume_kg: null, reps: 21, sets: 2 },
    ])
    const w = mount(GymVolume, { props: { today: data().today, catalog: [...data().catalog, another], revision: 0 },
      global: { stubs: { LineChart: { props: ['series', 'xMin', 'xMax'], template: '<div />' } } } })
    await flushPromises()
    const chart = w.findComponent(LineChart)
    expect(chart.props('series')).toMatchObject([
      { id: weighted, points: [{ y: 175 }] },
      { id: another.id, points: [{ y: 52.5 }] },
      { id: bodyweight, dashed: true, axis: 'reps', points: [{ y: 21 }] },
    ])
    expect(new Set(chart.props('series').map(line => line.color)).size).toBe(3)
    expect(w.get('.gym-volume-legend').text()).toContain('Отжимания · повторы')
    const zoom = w.findComponent({ name: 'RangeSlider' })
    const from = chart.props('xMin')!, to = chart.props('xMax')!
    expect(to - from).toBe(399)
    zoom.vm.$emit('update:modelValue', [from + 30, to - 10])
    await w.vm.$nextTick()
    expect([chart.props('xMin'), chart.props('xMax')]).toEqual([from + 30, to - 10])
    await zoom.get('.range-heading button').trigger('click')
    expect([chart.props('xMin'), chart.props('xMax')]).toEqual([from, to])
    expect(gymRepository.volume).toHaveBeenCalledTimes(1)
    w.unmount()
  })
  it.each([['0,1', 0.1], ['13', 13], ['12,5', 12.5]])('formats weight as %s кг', async (label, value) => {
    vi.mocked(gymRepository.load).mockResolvedValue({ ...data(), version: 1, exercises: [{ exercise_id: weighted, weight_kg: value, reps: [8] }] })
    const w = mount(GymView, { global: { plugins: [await router()] } }); await ready(w)
    expect(w.get('[aria-label="Вес: Жим стоя"]').text()).toBe(label + ' кг')
    w.unmount()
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
