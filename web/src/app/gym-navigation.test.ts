import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import App from './App.vue'
import { useSessionStore } from './stores/session'
vi.mock('virtual:pwa-register/vue', () => ({ useRegisterSW: () => ({ needRefresh: false, updateServiceWorker: vi.fn() }) }))
it('shows exactly six tabs in the approved order including /gym', async () => {
  const pinia = createPinia(), session = useSessionStore(pinia)
  session.session = { userId: 'fictional-nav' }
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/gym', component: { template: '<div />' } }] })
  await router.push('/gym'); await router.isReady()
  const w = mount(App, { global: { plugins: [pinia, router] } })
  const links = w.get('nav[aria-label="Основные разделы"]').findAll('a')
  expect(links.map(l => l.text())).toEqual(['Сегодня', 'Обзор', 'Трекеры', 'Деньги', 'Тренировки', 'Ещё'])
  expect(links.map(l => l.attributes('href'))).toEqual(['/today', '/overview', '/trackers', '/money', '/gym', '/more'])
  w.unmount()
})
