import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, it, expect, vi } from 'vitest'
import { authRepository, type UserSession } from '@/api'
import { draftsFor, writeQueue } from '@/shared'
import { useSessionStore } from './session'
vi.mock('@/api', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => vi.fn()), signIn: vi.fn(), signOut: vi.fn() } }))
beforeEach(() => { setActivePinia(createPinia()); vi.clearAllMocks() })
it('deduplicates initialization', async () => {
  vi.mocked(authRepository.session).mockResolvedValue(null)
  const store = useSessionStore(); await Promise.all([store.initialize(), store.initialize()])
  expect(authRepository.session).toHaveBeenCalledTimes(1); expect(store.session).toBeNull()
})
it('does not overwrite a fresh auth event with a stale session response', async () => {
  let resolve!: (value: UserSession | null) => void
  let change!: (value: UserSession | null) => void
  vi.mocked(authRepository.session).mockReturnValue(new Promise((r) => { resolve = r }))
  vi.mocked(authRepository.onChange).mockImplementation((callback) => { change = callback; return vi.fn() })
  const store = useSessionStore(); const ready = store.initialize()
  change(null); resolve({ userId: 'fictional-old-user' }); await ready
  expect(store.session).toBeNull()
})
it('clears the signed-out user drafts and queue', async () => {
  vi.mocked(authRepository.signOut).mockResolvedValue(undefined)
  const store = useSessionStore(); store.session = { userId: 'fictional-a' }
  draftsFor('fictional-a').save('form', 'Пример')
  await writeQueue.enqueue({ idempotency_key: crypto.randomUUID(), user_id: 'fictional-a', module: 'example', payload: {}, queued_at: new Date().toISOString() })
  await store.signOut()
  expect(store.session).toBeNull(); expect(await writeQueue.list('fictional-a')).toEqual([])
  expect(draftsFor('fictional-a').read('form', (v): v is string => typeof v === 'string')).toBeNull()
})
it('retries failed initialization and replaces the previous subscription', async () => {
  const unsubscribe = vi.fn()
  vi.mocked(authRepository.onChange).mockReturnValue(unsubscribe)
  vi.mocked(authRepository.session).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ userId: 'fictional-a' })
  const store = useSessionStore()
  await store.initialize()
  expect(store.error).toBe('offline')
  await store.initialize()
  expect(store.session).toEqual({ userId: 'fictional-a' })
  expect(store.error).toBe('')
  expect(unsubscribe).toHaveBeenCalledOnce()
})
