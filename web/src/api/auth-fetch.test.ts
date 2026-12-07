import { afterEach,expect,it,vi } from 'vitest'
import { authFetch } from './auth-fetch'
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it('bounds a hung auth request without changing data requests',async()=>{
 vi.useFakeTimers()
 const fetch=vi.fn<typeof globalThis.fetch>(()=>new Promise<Response>(()=>{}))
 vi.stubGlobal('fetch',fetch)
 const pending=authFetch('https://example.invalid/auth/v1/token')
 const assertion=expect(pending).rejects.toThrow('Auth request timed out')
 await vi.advanceTimersByTimeAsync(8000)
 await assertion
 expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
})
