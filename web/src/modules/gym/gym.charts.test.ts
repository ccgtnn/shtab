import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { gymRepository } from '@/api'
import { LineChart } from '@/shared'
import GymView from './GymBarbellView.vue'
import GymProgress from './GymProgress.vue'
import GymVolume from './GymVolume.vue'
import { data, weighted, bodyweight, ready, router, registerGymTests } from './testing/harness'
vi.mock('@/api/auth', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => () => {}) } }))
vi.mock('@/api/gym', async importOriginal => ({ ...await importOriginal<Record<string, unknown>>(), gymRepository: { days: vi.fn(), load: vi.fn(), progress: vi.fn(), volume: vi.fn(), summary: vi.fn(), execute: vi.fn() } }))
registerGymTests()

describe('gym progress and volume', () => {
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
})
