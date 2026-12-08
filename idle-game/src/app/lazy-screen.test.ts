import { flushPromises,mount } from '@vue/test-utils'
import { defineComponent,h,nextTick,ref } from 'vue'
import { afterEach,expect,it,vi } from 'vitest'
import { lazyScreen } from './lazy-screen'
import { screenRecoveryKey } from './screen-recovery'
const wrappers:ReturnType<typeof mount>[]=[]
afterEach(()=>{wrappers.forEach(w=>w.unmount());wrappers.length=0;vi.useRealTimers();vi.restoreAllMocks()})
const loaded=defineComponent({setup:()=>()=>h('p','Экран открыт')})
function show(loader:()=>Promise<typeof loaded>){
 const page=ref('screen'),home=vi.fn(()=>{page.value='home'}),refresh=vi.fn(async()=>{}),Screen=lazyScreen(loader)
 const wrapper=mount(defineComponent({setup:()=>()=>page.value==='screen'?h(Screen):h('button',{onClick:()=>{page.value='screen'}},'Войти')}),{global:{provide:{[screenRecoveryKey as symbol]:{home,refresh}}}})
 wrappers.push(wrapper)
 return {wrapper,home,refresh}
}
it('retries a failed import once and opens the screen',async()=>{
 const loader=vi.fn().mockRejectedValueOnce(new Error('chunk')).mockResolvedValue(loaded)
 const {wrapper}=show(loader);await flushPromises()
 expect(loader).toHaveBeenCalledTimes(2);expect(wrapper.text()).toBe('Экран открыт')
})
it('shows loading after 200ms and times out at 15s',async()=>{
 vi.useFakeTimers()
 const {wrapper}=show(()=>new Promise(()=>{}))
 expect(wrapper.text()).toBe('')
 await vi.advanceTimersByTimeAsync(200);expect(wrapper.text()).toBe('Загрузка…')
 await vi.advanceTimersByTimeAsync(14800);expect(wrapper.text()).toContain('Вышла новая версия?')
})
it('shows actions after two failures, goes home and retries on re-entry',async()=>{
 const loader=vi.fn().mockRejectedValue(new Error('chunk'))
 const {wrapper,home,refresh}=show(loader);await flushPromises()
 expect(wrapper.text()).toContain('Не удалось открыть экран. Обнови игру, прогресс сохранён')
 expect(wrapper.findAll('button').map(b=>b.text())).toEqual(['Обновить','На главную'])
 await wrapper.get('.failure-refresh').trigger('click');await wrapper.get('.failure-refresh').trigger('click');expect(refresh).toHaveBeenCalledTimes(1)
 await wrapper.get('.failure-home').trigger('click');expect(home).toHaveBeenCalledOnce()
 loader.mockResolvedValue(loaded)
 await wrapper.get('button').trigger('click');await flushPromises()
 expect(wrapper.text()).toBe('Экран открыт');expect(loader).toHaveBeenCalledTimes(3)
})
it('shows offline copy and follows connection changes',async()=>{
 vi.spyOn(navigator,'onLine','get').mockReturnValue(false)
 const {wrapper}=show(()=>Promise.reject(new Error('chunk')));await flushPromises()
 expect(wrapper.text()).toContain('Нет связи');expect(wrapper.text()).toContain('Экран откроется, когда появится интернет. Прогресс сохранён')
 vi.spyOn(navigator,'onLine','get').mockReturnValue(true);globalThis.dispatchEvent(new Event('online'));await nextTick()
 expect(wrapper.text()).toContain('Вышла новая версия?')
})
it('catches a render failure without logging its contents',async()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{})
 const broken=defineComponent({setup:()=>()=>{throw new Error('private payload')}})
 const {wrapper}=show(()=>Promise.resolve(broken));await flushPromises()
 expect(wrapper.text()).toContain('Что-то сломалось');expect(wrapper.text()).toContain('Вернись на главную или обнови игру. Прогресс сохранён')
 expect(log).toHaveBeenCalledExactlyOnceWith('[screen] Rendering failed')
})
