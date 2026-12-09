import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createUpdateChecker, usePwaUpdates } from './pwa-updates'
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
const registration = (update: () => Promise<unknown>) => ({ update }) as ServiceWorkerRegistration
it('shares the exact running promise for manual and automatic checks', async () => {
  let finish!: () => void
  const update = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
  const checker = createUpdateChecker(() => registration(update))
  const first = checker.checkForUpdate()
  expect(checker.checkForUpdate(true)).toBe(first)
  expect(checker.checkForUpdate()).toBe(first)
  await flushPromises(); expect(update).toHaveBeenCalledTimes(1)
  finish(); await first; expect(checker.checking.value).toBe(false)
})
it('throttles automatic checks for sixty seconds while manual checks bypass the limit', async () => {
  let time = 0
  const update = vi.fn().mockResolvedValue(undefined)
  const checker = createUpdateChecker(() => registration(update), () => time)
  await checker.checkForUpdate()
  time = 59_999; await checker.checkForUpdate()
  expect(update).toHaveBeenCalledTimes(1)
  await checker.checkForUpdate(true); await checker.checkForUpdate(true)
  expect(update).toHaveBeenCalledTimes(3)
  time += 60_000; await checker.checkForUpdate()
  expect(update).toHaveBeenCalledTimes(4)
})
it('accepts missing registrations and silently settles network failures', async () => {
  const checker = createUpdateChecker(() => null)
  await expect(checker.checkForUpdate(true)).resolves.toBeUndefined()
  const failed = createUpdateChecker(() => registration(async () => { throw new Error('offline') }))
  await expect(failed.checkForUpdate(true)).resolves.toBeUndefined()
  expect(failed.checking.value).toBe(false)
  expect(failed.checked.value).toBe(false)
})
it('checks visible tabs on visibility changes and every fifteen minutes, then cleans up', async () => {
  vi.useFakeTimers(); vi.setSystemTime(0)
  const visibility = vi.spyOn(globalThis.document, 'visibilityState', 'get').mockReturnValue('hidden')
  const update = vi.fn().mockResolvedValue(undefined)
  const w = mount(defineComponent({ setup() { usePwaUpdates(() => registration(update)); return () => null } }))
  globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(update).not.toHaveBeenCalled()
  visibility.mockReturnValue('visible'); globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0)
  expect(update).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(update).toHaveBeenCalledTimes(2)
  w.unmount()
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0)
  expect(update).toHaveBeenCalledTimes(2)
})
