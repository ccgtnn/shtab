import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { authRepository, aiAccessRepository } from '@/api'
import { aiAccessRoutes } from '@/modules/ai-access'
import { useSessionStore } from './stores/session'
import { loginReturnTo, sessionGuard } from './auth-navigation'
import LoginView from './views/LoginView.vue'
vi.mock('@/api', () => ({
  authRepository: { session: vi.fn(), onChange: vi.fn(() => vi.fn()), signIn: vi.fn(), signOut: vi.fn() },
  aiAccessRepository: { details: vi.fn(), list: vi.fn() },
}))
let wrapper: VueWrapper | undefined
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authRepository.session).mockResolvedValue(null)
  vi.mocked(authRepository.signIn).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(aiAccessRepository.list).mockResolvedValue([])
  vi.mocked(aiAccessRepository.details).mockResolvedValue({ authorizationId: 'fictional+request', clientId: 'fictional-client', clientName: 'Fictional AI', redirectUri: 'https://example.invalid/callback', scopes: [] })
})
afterEach(() => { wrapper?.unmount(); wrapper = undefined })
it('requires login and returns to the exact consent request after signing in', async () => {
  const pinia = createPinia(), store = useSessionStore(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { public: true } },
    { path: '/today', component: { template: '<div>Сегодня</div>' } }, ...aiAccessRoutes,
  ] })
  router.beforeEach(sessionGuard(store))
  await router.push('/oauth/consent?authorization_id=fictional%2Brequest'); await router.isReady()
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.returnTo).toBe('/oauth/consent?authorization_id=fictional%2Brequest')
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] } })
  await wrapper.get('input[type=email]').setValue('fictional@example.invalid')
  await wrapper.get('input[type=password]').setValue('fictional-password')
  await wrapper.get('form').trigger('submit'); await flushPromises()
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/oauth/consent'))
  await flushPromises()
  expect(router.currentRoute.value.query.authorization_id).toBe('fictional+request')
  expect(aiAccessRepository.details).toHaveBeenCalledWith('fictional+request')
  expect(wrapper.text()).toContain('Запрос подключения')
})
it.each(['https://example.invalid', '//example.invalid', '/\\example.invalid', '/login?returnTo=/login', '/login/', ['wrong'], null])('refuses unsafe login return %s', (value) => {
  expect(loginReturnTo(value)).toBe('/today')
})
it('keeps the protected route when a saved session is available offline', async () => {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  const store = useSessionStore(createPinia())
  const guard = sessionGuard(store)
  await expect(guard({ meta: {}, fullPath: '/today' } as never, {} as never, vi.fn())).resolves.toBeUndefined()
  expect(store.session).toEqual({ userId: 'fictional-user' })
})
