import { expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import AppVersion from './AppVersion.vue'
import { pwaUpdateKey } from './pwa-updates'
it('shows build version and manual checking/result status, hiding latest when an update exists', async () => {
  const checking = ref(false), checked = ref(false), hasUpdate = ref(false)
  let finish!: () => void
  const checkForUpdate = vi.fn(() => { checking.value = true; return new Promise<void>(resolve => { finish = () => { checking.value = false; checked.value = true; resolve() } }) })
  const w = mount(AppVersion, { global: { provide: { [pwaUpdateKey as symbol]: { checking, checked, hasUpdate, checkForUpdate } } } })
  expect(w.text()).toContain('Версия ')
  await w.get('button').trigger('click')
  expect(checkForUpdate).toHaveBeenCalledWith(true)
  expect(w.text()).toContain('Проверяю…')
  finish(); await flushPromises()
  expect(w.text()).toContain('Установлена последняя версия')
  hasUpdate.value = true; await flushPromises()
  expect(w.text()).not.toContain('Установлена последняя версия'); w.unmount()
})
