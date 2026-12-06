import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import App from './App.vue'
import { useGameStore } from './store'
import { createInitialState } from '../meta'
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

it('opens the profile from its accessible art button and renders all profile art',async()=>{
  const pinia=createPinia()
  const game=useGameStore(pinia)
  game.auth='signed-in'
  game.view={...game.view,state:createInitialState(42,0)}
  const start=vi.spyOn(game,'start').mockResolvedValue(undefined)
  const profile=vi.spyOn(game,'profile').mockResolvedValue(null)
  const app=mount(App,{global:{plugins:[pinia]}})
  await app.findAll('button').find(button=>button.text()==='Открыть тренажёры')!.trigger('click')
  const button=app.get('button[aria-label="Профиль"]')
  expect(button.get('img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/profile-icon.webp`)
  expect(button.get('img').attributes('alt')).toBe('')
  await button.trigger('click')
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(app.get('.profile-index-ring img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/index-ring.webp`)
  expect(app.get('.profile-streak img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/streak-flame.webp`)
  app.unmount()
  start.mockRestore()
  profile.mockRestore()
})
