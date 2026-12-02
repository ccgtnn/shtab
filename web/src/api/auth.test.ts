import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { ensureSettings } from './settings'
import { authRepository } from './auth'
vi.mock('./client', () => ({ getClient: vi.fn() }))
vi.mock('./settings', () => ({ ensureSettings: vi.fn() }))
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks() })
function savedSession() {
  vi.mocked(getClient).mockReturnValue({ auth: {
    getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'fictional-user' } } }, error: null }),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  } } as unknown as ReturnType<typeof getClient>)
}
it('restores the saved offline session without waiting for settings', async () => {
  savedSession()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await expect(authRepository.session()).resolves.toEqual({ userId: 'fictional-user' })
  expect(ensureSettings).not.toHaveBeenCalled()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.mocked(ensureSettings).mockResolvedValue(undefined)
  window.dispatchEvent(new Event('online'))
  await vi.waitFor(() => expect(ensureSettings).toHaveBeenCalledWith('fictional-user'))
})
it('returns the authenticated session while settings is stalled or rejected', async () => {
  savedSession()
  vi.mocked(ensureSettings).mockReturnValue(new Promise(() => {}))
  await expect(authRepository.session()).resolves.toEqual({ userId: 'fictional-user' })
  vi.mocked(ensureSettings).mockRejectedValue(new Error('offline'))
  await expect(authRepository.session()).resolves.toEqual({ userId: 'fictional-user' })
})
