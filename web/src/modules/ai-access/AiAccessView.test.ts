import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { aiAccessRepository } from '@/api'
import AiAccessView from './AiAccessView.vue'
vi.mock('@/api', () => ({ aiAccessRepository: { list: vi.fn(), create: vi.fn(), revoke: vi.fn() } }))
const connection = { id: 'fictional-row', clientId: 'fictional-client', agent: 'claude' as const, mode: 'ro' as const, note: 'Fictional note', createdAt: '2025-01-08T12:00:00Z', revokedAt: null }
const wrappers: VueWrapper[] = []
const failures: unknown[] = []
beforeEach(() => {
  vi.clearAllMocks(); failures.length = 0
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => failures.push(args))
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
  vi.mocked(aiAccessRepository.list).mockResolvedValue([connection])
  vi.mocked(aiAccessRepository.create).mockResolvedValue(undefined)
  vi.mocked(aiAccessRepository.revoke).mockResolvedValue({ grantRevoked: true, message: 'Доступ и OAuth-грант отозваны.' })
})
afterEach(() => { wrappers.splice(0).forEach((wrapper) => wrapper.unmount()); expect(failures).toEqual([]); vi.restoreAllMocks() })
async function view() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/more/ai-access', component: AiAccessView }, { path: '/more', component: { template: '<div />' } }] })
  await router.push('/more/ai-access'); await router.isReady()
  const wrapper = mount(AiAccessView, { attachTo: document.body, global: { plugins: [router], config: { errorHandler: (error) => failures.push(error) } } })
  wrappers.push(wrapper); await flushPromises(); return wrapper
}
function button(wrapper: VueWrapper, label: string) {
  const found = wrapper.findAll('button').find((item) => item.text() === label)
  if (!found) throw new Error(`Missing button: ${label}`)
  return found
}
it('fully mounts access management and its dialogs with real shared components', async () => {
  const wrapper = await view()
  expect(wrapper.findAll('dialog')).toHaveLength(2)
  for (const value of ['Claude', connection.clientId, 'Только чтение', '08.01.2025', 'Активно', 'Fictional note']) expect(wrapper.text()).toContain(value)
  expect(wrapper.find('section.card').exists()).toBe(true)
  expect(aiAccessRepository.revoke).not.toHaveBeenCalled()
})
it('confirms revoke before sending the command, then shows revoked status', async () => {
  const wrapper = await view()
  await button(wrapper, 'Отозвать').trigger('click'); await flushPromises()
  expect(wrapper.get('dialog[aria-label="Отозвать доступ?"]').attributes('open')).toBeDefined()
  expect(aiAccessRepository.revoke).not.toHaveBeenCalled()
  vi.mocked(aiAccessRepository.list).mockResolvedValue([{ ...connection, revokedAt: '2025-01-09T12:00:00Z' }])
  await button(wrapper, 'Подтвердить отзыв').trigger('click'); await flushPromises()
  expect(aiAccessRepository.revoke).toHaveBeenCalledWith(connection)
  expect(wrapper.text()).toContain('Отозвано')
  expect(wrapper.text()).toContain('OAuth-грант отозваны')
})
it('canceling confirmation leaves the connection untouched', async () => {
  const wrapper = await view()
  await button(wrapper, 'Отозвать').trigger('click'); await flushPromises()
  await button(wrapper, 'Отмена').trigger('click'); await flushPromises()
  expect(aiAccessRepository.revoke).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Активно')
})
it('fully mounts the form and creates only a read-only connection', async () => {
  const wrapper = await view()
  await button(wrapper, '+ Подключение').trigger('click'); await flushPromises()
  const form = wrapper.get('form')
  expect(form.get('option[value="rw"]').attributes('disabled')).toBeDefined()
  await form.get('input').setValue('fictional-new-client')
  await form.get('select').setValue('chatgpt')
  await form.get('textarea').setValue('Fictional connection')
  await form.trigger('submit'); await flushPromises()
  expect(aiAccessRepository.create).toHaveBeenCalledWith({ clientId: 'fictional-new-client', agent: 'chatgpt', note: 'Fictional connection' })
})
it('shows a partial revoke and allows retry while keeping the registry revoked', async () => {
  const wrapper = await view()
  vi.mocked(aiAccessRepository.revoke).mockResolvedValue({ grantRevoked: false, message: 'Доступ в Штабе отозван, но OAuth-грант отозвать не удалось.' })
  vi.mocked(aiAccessRepository.list).mockRejectedValue(new Error('Не удалось обновить список'))
  await button(wrapper, 'Отозвать').trigger('click'); await flushPromises()
  await button(wrapper, 'Подтвердить отзыв').trigger('click'); await flushPromises()
  expect(wrapper.text()).toContain('Отозвано')
  expect(button(wrapper, 'Повторить отзыв OAuth').exists()).toBe(true)
})
it('renders empty data and loading failure without render/watch exceptions', async () => {
  vi.mocked(aiAccessRepository.list).mockResolvedValue([])
  const wrapper = await view()
  expect(wrapper.text()).toContain('Подключений пока нет')
  wrapper.unmount(); wrappers.pop()
  vi.mocked(aiAccessRepository.list).mockRejectedValue(new Error('API недоступен'))
  const failed = await view()
  expect(failed.text()).toContain('API недоступен')
})
