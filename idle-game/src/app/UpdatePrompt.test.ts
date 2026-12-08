import { mount,flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref,nextTick } from 'vue'
import { afterEach,expect,it,vi } from 'vitest'
import App from './App.vue'
import { useGameStore } from './store'
import { createInitialState } from '../meta'
const refresh=ref(false)
const update=vi.hoisted(()=>vi.fn())
vi.mock('virtual:pwa-register/vue',()=>({useRegisterSW:()=>({needRefresh:refresh,updateServiceWorker:update})}))
let app:ReturnType<typeof mount>|undefined
afterEach(()=>{app?.unmount();app=undefined;refresh.value=false;vi.restoreAllMocks();update.mockReset()})
function show(){
 const pinia=createPinia(),game=useGameStore(pinia)
 game.auth='signed-in';game.view={...game.view,state:createInitialState(42,0)}
 vi.spyOn(game,'start').mockResolvedValue(undefined)
 app=mount(App,{global:{plugins:[pinia]},attachTo:document.body})
 return game
}
const dialog=()=>document.querySelector('[aria-labelledby="update-title"]')
it('teleports the update prompt on home, reports preserved pending actions and dismisses for the app session',async()=>{
 const game=show();game.view.pending=2;refresh.value=true;await nextTick()
 expect(dialog()?.textContent).toContain('Непереданные действия останутся на этом устройстве и отправятся позже.')
 expect(dialog()?.querySelector('.update-emblem')?.getAttribute('src')).toContain('nav-hq.webp')
 expect(app!.find('[role="alertdialog"]').exists()).toBe(false) // It is in body, outside main.
 const later=dialog()!.querySelector<HTMLButtonElement>('.update-later')!
 later.click();await nextTick();expect(dialog()).toBeNull()
 await app!.get('[aria-label="Каюты"]').trigger('click');await vi.dynamicImportSettled();await flushPromises()
 expect(app!.get('.screen-header h2').text()).toBe('Каюты')
 await app!.get('.screen-back').trigger('click');await nextTick()
 expect(dialog()).toBeNull()
})
it('never interrupts another screen, then allows updating from home',async()=>{
 show()
 await app!.findAll('.home-nav-tile').find(b=>b.text()==='Призыв')!.trigger('click')
 await vi.dynamicImportSettled();await flushPromises()
 refresh.value=true;await nextTick();expect(dialog()).toBeNull()
 await app!.get('.screen-back').trigger('click');await nextTick()
 expect(dialog()?.textContent).toContain('Новая версия готова. Прогресс сохранён.')
 dialog()!.querySelector<HTMLButtonElement>('.update-primary')!.click();await nextTick()
 expect(update).toHaveBeenCalledExactlyOnceWith(true)
})
