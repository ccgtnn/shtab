import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import App from './App.vue'
import { readSession } from '../infra'
vi.mock('virtual:pwa-register/vue', () => ({ useRegisterSW: () => ({ needRefresh: false, updateServiceWorker: vi.fn() }) }))
vi.mock('../infra', async original=>{
  const actual=await original<typeof import('../infra')>()
  return {...actual,readSession:vi.fn(),onSessionChange:vi.fn(()=>()=>{})}
})
it('shows the Shtab sign-in link without a session',async()=>{
  vi.mocked(readSession).mockResolvedValue(null)
  const app=mount(App,{global:{plugins:[createPinia()]}})
  await flushPromises()
  expect(app.text()).toContain('Войдите в Штаб')
  expect(app.get('a').attributes('href')).toBe('/shtab/')
  app.unmount()
})
