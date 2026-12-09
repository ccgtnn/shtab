import { mount, flushPromises } from '@vue/test-utils'
import { ref as vueRef } from 'vue'
import * as pwaUpdates from './pwa-updates'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import App from './App.vue'
import { useGameStore } from './store'
import { createInitialState } from '../meta'
import { readSession } from '../infra'
const sw = vi.hoisted(() => ({ registered: null as null | ((url: string, registration?: ServiceWorkerRegistration) => void) }))
vi.mock('virtual:pwa-register/vue', () => ({ useRegisterSW: (options?: {onRegisteredSW?: typeof sw.registered}) => {
  sw.registered = options?.onRegisteredSW ?? null
  return { needRefresh: false, updateServiceWorker: vi.fn() }
} }))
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
  expect(app.find('.currency-bar').exists()).toBe(false)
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
  await app.findAll('button').find(button=>button.text()==='Тренажёры')!.trigger('click')
  const button=app.get('button[aria-label="Профиль"]')
  expect(button.get('img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/profile-icon.webp`)
  expect(button.get('img').attributes('alt')).toBe('')
  await button.trigger('click')
  await vi.dynamicImportSettled()
  await flushPromises()
  expect(app.get('.profile-index-ring img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/index-ring.webp`)
  expect(app.get('.profile-streak img').attributes('src')).toBe(`${import.meta.env.BASE_URL}art/streak-flame.webp`)
  expect(app.get('.screen-header h2').text()).toBe('Когнитивный профиль')
  expect(app.findAll('.currency-bar')).toHaveLength(1)
  await app.get('.screen-back').trigger('click')
  expect(app.get('.screen-header h2').text()).toBe('Тренажёры')
  expect(app.findAll('.currency-bar')).toHaveLength(1)
  app.unmount()
  start.mockRestore()
  profile.mockRestore()
})

it('shows the home HQ link and navigates from all five icon tiles',async()=>{
  const pinia=createPinia(),game=useGameStore(pinia)
  game.auth='signed-in'
  game.view={...game.view,state:createInitialState(42,0)}
  const start=vi.spyOn(game,'start').mockResolvedValue(undefined)
  const app=mount(App,{global:{plugins:[pinia]}})
  expect(app.get('a[aria-label="Вернуться в Штаб"]').attributes('href')).toBe('/shtab/')
  expect(app.get('.hq-link img').attributes('src')).toContain('nav-hq.webp')
  for(const [label,icon,selector] of [
    ['Кампания','nav-campaign.webp','.campaign-view'],
    ['Экипаж','nav-crew.webp','.crew-view'],
    ['Призыв','nav-summon.webp','.summon-view'],
    ['Тренажёры','game-memory','.trainer-list-item'],
  ] as const){
    const tile=app.findAll('.home-nav-tile').find(b=>b.text()===label)!
    expect(tile.get('img').attributes('src')).toContain(icon)
    await tile.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(app.find(selector).exists()).toBe(true)
    expect(app.find('.hq-link').exists()).toBe(false)
    expect(app.findAll('.screen-header')).toHaveLength(1)
    expect(app.get('.screen-header h2').text()).toBe(label)
    expect(app.findAll('.currency-bar')).toHaveLength(label==='Кампания'?0:1)
    expect(app.get('.ship-shell').classes().includes('with-currencies')).toBe(label!=='Кампания')
    await app.get('.screen-back').trigger('click')
    await flushPromises()
    expect(app.findAll('.home-nav-tile')).toHaveLength(5)
  }
  game.view={...game.view,state:null}
  await flushPromises()
  expect(app.findAll('.home-nav-tile').every(b=>b.attributes('disabled')!==undefined)).toBe(true)
  app.unmount()
  start.mockRestore()
})

it('returns from summon to the crew that opened it, keeping exactly one resource bar',async()=>{
  const pinia=createPinia(),game=useGameStore(pinia)
  game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
  const start=vi.spyOn(game,'start').mockResolvedValue(undefined)
  const app=mount(App,{global:{plugins:[pinia]}})
  try{
    await app.findAll('.home-nav-tile').find(b=>b.text()==='Экипаж')!.trigger('click')
    await vi.dynamicImportSettled();await flushPromises()
    await app.findAll('button').find(b=>b.text()==='Призыв')!.trigger('click')
    await vi.dynamicImportSettled();await flushPromises()
    expect(app.get('.screen-header h2').text()).toBe('Призыв')
    expect(app.findAll('.currency-bar')).toHaveLength(1)
    await app.get('.screen-back').trigger('click');await flushPromises()
    expect(app.get('.screen-header h2').text()).toBe('Экипаж')
    expect(app.findAll('.currency-bar')).toHaveLength(1)
  }finally{app.unmount();start.mockRestore()}
})

it('keeps the tower locked until chapter ten is completed and returns through the shared header',async()=>{
  const pinia=createPinia(),game=useGameStore(pinia)
  game.auth='signed-in'
  const state=createInitialState(42,0)
  state.maxReachedChapter=10
  game.view={...game.view,state}
  vi.spyOn(game,'start').mockResolvedValue(undefined)
  const app=mount(App,{global:{plugins:[pinia]}})
  const tile=()=>app.findAll('.home-nav-tile').find(b=>b.text().startsWith('Башня'))!
  expect(tile().attributes('disabled')).toBeDefined()
  expect(tile().text()).toContain('Глава 10')
  game.view={...game.view,state:{...state,maxReachedChapter:11}}
  await flushPromises()
  await tile().trigger('click')
  await vi.dynamicImportSettled();await flushPromises()
  expect(app.text()).toContain('Побед сегодня 0/10')
  expect(app.get('.screen-header h2').text()).toBe('Башня Разлома')
  await app.get('.screen-back').trigger('click')
  expect(app.findAll('.home-nav-tile')).toHaveLength(5)
  app.unmount()
})

it('opens cargo from the ship badge and retains five navigation tiles',async()=>{
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 expect(app.findAll('.home-nav-tile')).toHaveLength(5)
 expect(app.get('.cargo-link img').attributes('width')).toBe('60')
 expect(app.get('.cargo-count').text()).toBe('1')
 expect(app.find('.ship-art .cargo-link').exists()).toBe(true)
 expect(app.find('.home-header .cargo-link').exists()).toBe(false)
 expect(app.find('.ship-status').exists()).toBe(false)
 expect(app.get('.home-header .sync-button').attributes('aria-label')).toBe('Синхронизировано')
 await app.get('button[aria-label="Трюм, предметов: 1"]').trigger('click')
 await vi.dynamicImportSettled();await flushPromises()
 expect(app.get('.screen-header h2').text()).toBe('Трюм')
 await app.get('.screen-back').trigger('click')
 expect(app.findAll('.home-nav-tile')).toHaveLength(5)
 app.unmount()
})

it('shows the sandbox strip and launcher only with sandbox=1 and reserves their top space',()=>{
 for(const enabled of [false,true]){
  history.replaceState({},'',enabled?'/?sandbox=1':'/')
  const pinia=createPinia(),game=useGameStore(pinia)
  game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
  vi.spyOn(game,'start').mockResolvedValue(undefined)
  const app=mount(App,{global:{plugins:[pinia]}})
  expect(app.find('.sandbox-bar').exists()).toBe(enabled)
  expect(app.find('.sandbox-launcher').exists()).toBe(enabled)
  expect(app.get('.ship-shell').classes().includes('in-sandbox')).toBe(enabled)
  expect(app.find('.screen-backdrop').exists()).toBe(false)
  app.unmount()
 }
 history.replaceState({},'','/')
})

it('orders home sections and disables an empty Shtab claim',async()=>{
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 const html=app.html()
 const positions=['ship-panel','home-nav','training-panel','chosen-chest','shtab-card'].map(name=>html.indexOf(name))
 expect(positions.every(pos=>pos>=0)).toBe(true)
 expect(positions).toEqual([...positions].sort((a,b)=>a-b))
 expect(app.get('.ship-art').element.nextElementSibling?.classList.contains('home-nav')).toBe(true)
 expect(app.get('.shtab-card > button').attributes('disabled')).toBeDefined()
 app.unmount()
})

it('keeps a blocked reason visible without opening the cloud, even while offline wins priority',()=>{
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0),offline:true,blocked:true,notice:'Неподдерживаемая версия сохранения'}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 expect(app.get('.home-header .sync-button').attributes('aria-label')).toBe('Нет сети')
 expect(app.get('.blocked-reason').text()).toContain('Неподдерживаемая версия сохранения')
 expect(app.find('.sync-explanation').exists()).toBe(false)
 app.unmount()
})

it('disables Shtab claim when a recorded sleep meets neither target and no other reward is available',()=>{
 const pinia=createPinia(),game=useGameStore(pinia),day='2026-12-08'
 const red={day,sleep_logged:true,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0),feed:{today:red,yesterday:{...red,day:'2026-12-07'},server_now_ms:0}}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 expect(app.get('.shtab-card > button').attributes('disabled')).toBeDefined()
 expect(app.get('.shtab-card').text()).not.toContain('Забрано')
 app.unmount()
})

it('shows action errors on any screen for four seconds while preserving sync notices',async()=>{
 vi.useFakeTimers()
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 try{
  await app.findAll('.home-nav-tile').find(b=>b.text()==='Призыв')!.trigger('click')
  await vi.dynamicImportSettled();await flushPromises()
  game.view={...game.view,notice:'Сохранение остановлено.',blocked:true,actionError:{sequence:1,message:'Не хватает ресурсов'}}
  await flushPromises()
  expect(app.get('.game-action-error').text()).toBe('Не хватает ресурсов')
  expect(app.findAll('.currency-bar')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(3999)
  expect(app.find('.game-action-error').exists()).toBe(true)
  game.view={...game.view,actionError:{sequence:2,message:'Не хватает ресурсов'}}
  await flushPromises();await vi.advanceTimersByTimeAsync(3999)
  expect(app.find('.game-action-error').exists()).toBe(true)
  await vi.advanceTimersByTimeAsync(1)
  expect(app.find('.game-action-error').exists()).toBe(false)
  expect(game.view.notice).toBe('Сохранение остановлено.')
  expect(game.view.blocked).toBe(true)
 }finally{app.unmount();vi.restoreAllMocks();vi.useRealTimers()}
})
it('checks updates automatically after successful sync notifications',async()=>{
 vi.mocked(readSession).mockResolvedValue(null)
 const checkForUpdate=vi.fn().mockResolvedValue(undefined)
 const spy=vi.spyOn(pwaUpdates,'usePwaUpdates').mockReturnValue({checking:vueRef(false),checked:vueRef(false),checkForUpdate})
 const pinia=createPinia(),app=mount(App,{global:{plugins:[pinia]}})
 try{
  await flushPromises();checkForUpdate.mockClear()
  const game=useGameStore(pinia)
  game.successfulSyncs++
  await flushPromises()
  expect(checkForUpdate).toHaveBeenCalledExactlyOnceWith(false)
 }finally{app.unmount();spy.mockRestore()}
})

it('checks manually when tapping the sync cloud and starts synchronization too',async()=>{
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
 const start=vi.spyOn(game,'start').mockResolvedValue(undefined),sync=vi.spyOn(game,'sync').mockResolvedValue(undefined)
 const checkForUpdate=vi.fn().mockResolvedValue(undefined)
 const spy=vi.spyOn(pwaUpdates,'usePwaUpdates').mockReturnValue({checking:vueRef(false),checked:vueRef(false),checkForUpdate})
 const app=mount(App,{global:{plugins:[pinia]}})
 try{
  await app.get('.sync-button').trigger('click');await flushPromises()
  expect(sync).toHaveBeenCalledTimes(1)
  expect(checkForUpdate).toHaveBeenCalledWith(true)
 }finally{app.unmount();start.mockRestore();sync.mockRestore();spy.mockRestore()}
})

it('checks the game worker immediately after registration',async()=>{
 vi.mocked(readSession).mockResolvedValue(null)
 const app=mount(App,{global:{plugins:[createPinia()]}})
 const update=vi.fn().mockResolvedValue(undefined)
 sw.registered?.('',{update} as unknown as ServiceWorkerRegistration)
 await flushPromises()
 expect(update).toHaveBeenCalledTimes(1);app.unmount()
})

it('does not advance its clock while hidden and updates immediately when visible',async()=>{
 vi.useFakeTimers()
 const {systemClock}=await import('../infra')
 const now=vi.spyOn(systemClock,'nowMs').mockReturnValue(0)
 const visibility=vi.spyOn(document,'visibilityState','get').mockReturnValue('visible')
 const pinia=createPinia(),game=useGameStore(pinia)
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 vi.spyOn(game,'sync').mockResolvedValue(undefined)
 const app=mount(App,{global:{plugins:[pinia]}})
 try{
  now.mockClear();visibility.mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(5000)
  expect(now).not.toHaveBeenCalled()
  visibility.mockReturnValue('visible');document.dispatchEvent(new Event('visibilitychange'))
  expect(now).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(1000)
  expect(now).toHaveBeenCalledTimes(2)
 }finally{app.unmount();visibility.mockRestore();now.mockRestore();vi.useRealTimers()}
})
