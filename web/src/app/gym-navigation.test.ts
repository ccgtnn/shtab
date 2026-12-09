import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import type { Ref } from 'vue'
import AppVersion from './AppVersion.vue'
import App from './App.vue'
import { useSessionStore } from './stores/session'
const sw = vi.hoisted(() => ({ refresh: null as Ref<boolean> | null, registered: null as null | ((url: string, registration?: ServiceWorkerRegistration) => void) }))
vi.mock('virtual:pwa-register/vue', async () => { const { ref } = await import('vue'); return { useRegisterSW: (options?: {onRegisteredSW?: typeof sw.registered}) => {
  sw.registered = options?.onRegisteredSW ?? null
  sw.refresh = ref(false)
  return { needRefresh: sw.refresh, updateServiceWorker: vi.fn() }
} } })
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

it('checks this application worker immediately after registration', async () => {
 const router = createRouter({history:createMemoryHistory(),routes:[{path:'/',component:{render:()=>null},meta:{public:true}}]})
 await router.push('/');await router.isReady()
 const w = mount(App,{global:{plugins:[createPinia(),router]}})
 const update = vi.fn().mockResolvedValue(undefined)
 sw.registered?.('',{update} as unknown as ServiceWorkerRegistration)
 await flushPromises()
 expect(update).toHaveBeenCalledTimes(1);w.unmount()
})

it('manual checking shows an already waiting update after postponing it', async () => {
 const pinia=createPinia();useSessionStore(pinia).verified=true
 const router = createRouter({history:createMemoryHistory(),routes:[{path:'/',component:AppVersion,meta:{public:true}}]})
 await router.push('/');await router.isReady()
 const w = mount(App,{global:{plugins:[pinia,router]}})
 const update=vi.fn().mockResolvedValue(undefined)
 sw.registered?.('',{update,waiting:{}} as unknown as ServiceWorkerRegistration)
 await flushPromises()
 sw.refresh!.value=true;await flushPromises()
 await w.findAll('button').find(button=>button.text()==='Позже')!.trigger('click')
 expect(w.text()).not.toContain('Доступно обновление')
 await w.findAll('button').find(button=>button.text()==='Проверить обновления')!.trigger('click');await flushPromises()
 expect(w.text()).toContain('Доступно обновление');w.unmount()
})
