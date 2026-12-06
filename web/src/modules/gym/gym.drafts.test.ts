import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { gymRepository, GymConflictError } from '@/api'
import { draftsFor, writeQueue } from '@/shared'
import { data, weighted, harness, loaded, registerGymTests } from './testing/harness'
vi.mock('@/api/auth', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => () => {}) } }))
vi.mock('@/api/gym', async importOriginal => ({ ...await importOriginal<Record<string, unknown>>(), gymRepository: { load: vi.fn(), progress: vi.fn(), volume: vi.fn(), summary: vi.fn(), execute: vi.fn() } }))
registerGymTests()

describe('gym drafts and offline writes', () => {
  it('validates invalid reps restored from an older draft', async () => {
    const h = harness(); await loaded(h)
    h.vm.rows.value[0]!.reps = [1000]; h.vm.remember(); h.wrapper.unmount()
    const restored = harness(); await loaded(restored)
    await restored.vm.save()
    expect(restored.vm.error.value).toContain('Жим стоя: до 50 подходов, повторы')
    expect(gymRepository.execute).not.toHaveBeenCalled()
    restored.wrapper.unmount()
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
  it('isolates user drafts', async () => {
    draftsFor('other').save('gym:2026-12-02', { snapshot: data(), rows: [{ exercise_id: weighted, weight_kg: 99, reps: [99] }], version: 8, pendingId: null, failure: null })
    const h = harness(); await loaded(h); expect(h.vm.rows.value[0]!.reps).toEqual([]); expect(h.vm.version.value).toBe(0); h.wrapper.unmount()
  })
})
