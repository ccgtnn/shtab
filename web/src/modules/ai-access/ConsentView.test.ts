import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { aiAccessRepository } from '@/api'
import * as shared from '@/shared'
import ConsentView from './ConsentView.vue'
vi.mock('@/api', () => ({ aiAccessRepository: { details: vi.fn(), list: vi.fn(), approve: vi.fn(), deny: vi.fn() } }))
const details = { authorizationId: 'fictional-request', clientId: 'fictional-client', clientName: 'Fictional AI', redirectUri: 'https://example.invalid/callback', scopes: ['openid', 'profile'] }
const connection = { id: 'fictional-row', clientId: details.clientId, agent: 'claude' as const, mode: 'ro' as const, note: null, createdAt: '2025-01-08T12:00:00Z', revokedAt: null }
const wrappers: VueWrapper[] = []
const failures: unknown[] = []
beforeEach(() => {
  vi.clearAllMocks(); failures.length = 0
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { failures.push(args) })
  vi.spyOn(shared, 'leaveForOAuth').mockImplementation(() => {})
  vi.mocked(aiAccessRepository.details).mockResolvedValue(details)
  vi.mocked(aiAccessRepository.list).mockResolvedValue([connection])
  vi.mocked(aiAccessRepository.approve).mockResolvedValue('https://example.invalid/callback?code=fictional')
  vi.mocked(aiAccessRepository.deny).mockResolvedValue('https://example.invalid/callback?error=access_denied')
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  expect(failures).toEqual([]); vi.restoreAllMocks()
})
async function view(path = '/oauth/consent?authorization_id=fictional-request') {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/oauth/consent', component: ConsentView }, { path: '/more/ai-access', component: { template: '<div />' } },
  ] })
  await router.push(path); await router.isReady()
  const wrapper = mount(ConsentView, { global: { plugins: [router], config: { errorHandler: (error) => failures.push(error) } } })
  wrappers.push(wrapper); await flushPromises()
  return { wrapper, router }
}
function button(wrapper: VueWrapper, label: string) {
  const found = wrapper.findAll('button').find((item) => item.text() === label)
  if (!found) throw new Error(`Missing button: ${label}`)
  return found
}
it('fully mounts the consent screen with real Card/Button and displays the request', async () => {
  const { wrapper } = await view()
  expect(wrapper.findAll('section.card')).toHaveLength(1)
  for (const text of ['Fictional AI', details.clientId, details.redirectUri, 'openid, profile', 'Только чтение', 'сон', 'вес', 'дела']) expect(wrapper.text()).toContain(text)
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeUndefined()
  await button(wrapper, 'Разрешить').trigger('click'); await flushPromises()
  expect(aiAccessRepository.approve).toHaveBeenCalledWith('fictional-request')
  expect(shared.leaveForOAuth).toHaveBeenCalledWith('https://example.invalid/callback?code=fictional')
})
it.each([null, '2025-01-09T12:00:00Z'])('deny-by-default for missing/revoked registry connection', async (revokedAt) => {
  vi.mocked(aiAccessRepository.list).mockResolvedValue(revokedAt ? [{ ...connection, revokedAt }] : [])
  const { wrapper } = await view()
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeDefined()
  expect(wrapper.text()).toContain('Сначала добавьте это подключение в Настройки → Доступы ИИ')
  await button(wrapper, 'Разрешить').trigger('click')
  expect(aiAccessRepository.approve).not.toHaveBeenCalled()
  await button(wrapper, 'Отклонить').trigger('click'); await flushPromises()
  expect(aiAccessRepository.deny).toHaveBeenCalledWith('fictional-request')
  expect(shared.leaveForOAuth).toHaveBeenCalledWith('https://example.invalid/callback?error=access_denied')
})
it('registry failure keeps approval disabled but allows denial', async () => {
  vi.mocked(aiAccessRepository.list).mockRejectedValue(new Error('offline'))
  const { wrapper } = await view()
  expect(wrapper.get('[role=alert]').text()).toContain('реестр')
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeDefined()
  expect(button(wrapper, 'Отклонить').attributes('disabled')).toBeUndefined()
})
it('renders a missing authorization_id without calling the API or throwing', async () => {
  const { wrapper } = await view('/oauth/consent')
  expect(wrapper.get('[role=alert]').text()).toContain('нет authorization_id')
  expect(aiAccessRepository.details).not.toHaveBeenCalled()
})
it('renders expired/unavailable requests and offers retry', async () => {
  vi.mocked(aiAccessRepository.details).mockRejectedValue(new Error('Запрос просрочен. Начните подключение заново.'))
  const { wrapper } = await view()
  expect(wrapper.get('[role=alert]').text()).toContain('просрочен')
  expect(button(wrapper, 'Повторить проверку').exists()).toBe(true)
})
it('handles approval failure without redirect and closes the allow gate', async () => {
  vi.mocked(aiAccessRepository.approve).mockRejectedValue(new Error('Подключение отозвано'))
  const { wrapper } = await view()
  await button(wrapper, 'Разрешить').trigger('click'); await flushPromises()
  expect(wrapper.get('[role=alert]').text()).toContain('отозвано')
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeDefined()
  expect(shared.leaveForOAuth).not.toHaveBeenCalled()
})
it('blocks approval in a frame even for a registered client', async () => {
  vi.spyOn(window, 'self', 'get').mockReturnValue({} as Window & typeof globalThis)
  const { wrapper } = await view()
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeDefined()
  await button(wrapper, 'Разрешить').trigger('click')
  expect(aiAccessRepository.approve).not.toHaveBeenCalled()
})
it('does not approve an RW registry entry', async () => {
  vi.mocked(aiAccessRepository.list).mockResolvedValue([{ ...connection, mode: 'rw' }])
  const { wrapper } = await view()
  expect(button(wrapper, 'Разрешить').attributes('disabled')).toBeDefined()
})
