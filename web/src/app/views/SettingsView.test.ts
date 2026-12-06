import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect, it } from 'vitest'
import SettingsView from './SettingsView.vue'
it('links to Cognitive Ship with a normal full-page navigation', () => {
  const view = mount(SettingsView, { global: { plugins: [createPinia()], stubs: { RouterLink: true } } })
  try {
    const link = view.get('a[href="/shtab/idle-game/"]')
    expect(link.text()).toBe('🚀 Cognitive Ship')
    expect(link.attributes('target')).toBeUndefined()
  } finally { view.unmount() }
})
