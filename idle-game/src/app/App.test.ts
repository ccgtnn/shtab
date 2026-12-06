import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import App from './App.vue'

vi.mock('virtual:pwa-register/vue', () => ({ useRegisterSW: () => ({ needRefresh: false, updateServiceWorker: vi.fn() }) }))
it('mounts the isolated mobile placeholder', () => {
  const app = mount(App)
  expect(app.get('main h1').text()).toBe('Cognitive Ship RPG — скоро')
  app.unmount()
})
