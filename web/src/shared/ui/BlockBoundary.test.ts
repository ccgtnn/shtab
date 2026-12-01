import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, watch } from 'vue'
import { expect, it, vi } from 'vitest'
import BlockBoundary from './BlockBoundary.vue'
it('captures descendant watcher errors and remounts the block on retry', async () => {
  const fail = ref(false), unhandled = vi.fn()
  const Child = defineComponent({ setup() {
    watch(fail, value => { if (value) throw new Error('Fictional watcher failure') })
    return () => h('span', 'Содержимое')
  } })
  const w = mount(BlockBoundary, { props: { label: 'График' }, slots: { default: () => h(Child) }, global: { config: { errorHandler: unhandled } } })
  fail.value = true; await nextTick(); await flushPromises()
  expect(w.text()).toContain('Не удалось показать блок')
  expect(unhandled).not.toHaveBeenCalled()
  fail.value = false
  await w.get('button').trigger('click')
  expect(w.text()).toBe('Содержимое')
  w.unmount()
})
it('also captures errors while evaluating a scoped slot', async () => {
  let fail = true
  const unhandled = vi.fn()
  const w = mount(BlockBoundary, { props: { label: 'Календарь' }, slots: { default: () => {
    if (fail) throw new Error('Fictional slot failure')
    return h('span', 'Календарь восстановлен')
  } }, global: { config: { errorHandler: unhandled } } })
  await flushPromises()
  expect(w.text()).toContain('Не удалось показать блок')
  expect(unhandled).not.toHaveBeenCalled()
  fail = false
  await w.get('button').trigger('click')
  expect(w.text()).toBe('Календарь восстановлен')
  w.unmount()
})
