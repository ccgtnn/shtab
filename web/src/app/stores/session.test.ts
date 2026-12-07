import { createPinia, setActivePinia } from 'pinia'
import { afterEach,beforeEach, it, expect, vi } from 'vitest'
import { authRepository, type UserSession } from '@/api'
import { draftsFor, writeQueue } from '@/shared'
import { useSessionStore } from './session'
vi.mock('@/api', () => ({ authRepository: { session: vi.fn(), onChange: vi.fn(() => vi.fn()), signIn: vi.fn(), signOut: vi.fn() } }))
afterEach(()=>vi.useRealTimers())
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

it('keeps waiting after five seconds and accepts a late success',async()=>{
 vi.useFakeTimers()
 let resolve!:(value:UserSession|null)=>void
 vi.mocked(authRepository.session).mockReturnValue(new Promise(r=>{resolve=r}))
 const store=useSessionStore(),pending=store.initialize()
 await vi.advanceTimersByTimeAsync(5000)
 expect(store.slow).toBe(true)
 expect(store.verified).toBe(false)
 resolve({userId:'fictional-late'});await pending
 expect(store.session?.userId).toBe('fictional-late')
 expect(store.verified).toBe(true)
 expect(store.slow).toBe(false)
 store.dispose()
})
it('preserves cached session, drafts and queued writes on network failure and recovers on retry',async()=>{
 const store=useSessionStore()
 store.session={userId:'fictional-offline'}
 draftsFor('fictional-offline').save('form','Сохранить')
 await writeQueue.enqueue({idempotency_key:crypto.randomUUID(),user_id:'fictional-offline',module:'example',payload:{},queued_at:new Date().toISOString()})
 vi.mocked(authRepository.session).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({userId:'fictional-offline'})
 await store.initialize()
 expect(store.session?.userId).toBe('fictional-offline')
 expect(store.verified).toBe(false)
 expect(await writeQueue.list('fictional-offline')).toHaveLength(1)
 expect(draftsFor('fictional-offline').read('form',(v):v is string=>typeof v==='string')).toBe('Сохранить')
 await store.initialize(true)
 expect(store.verified).toBe(true)
 store.dispose()
})
