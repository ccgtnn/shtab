import { flushPromises,mount } from '@vue/test-utils'
import { defineComponent,ErrorCodes,h,nextTick,onBeforeUnmount,ref,watch } from 'vue'
import { afterEach,expect,it,vi } from 'vitest'
import { classifyScreenError,lazyScreen } from './lazy-screen'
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

it.each(['click','async click','watcher'] as const)('%s failure preserves the mounted screen and its state',async mode=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{}),unmount=vi.fn(),setups=vi.fn()
 const trainer=defineComponent({setup(){
  setups()
  const round=ref(0)
  onBeforeUnmount(unmount)
  if(mode==='watcher')watch(round,()=>{throw new Error('example failure')})
  function click(){round.value++;if(mode==='click')throw new Error('example failure')}
  async function asyncClick(){round.value++;await Promise.resolve();throw new Error('example failure')}
  return ()=>h('button',{onClick:mode==='async click'?asyncClick:click},'Раунд '+round.value)
 }})
 const {wrapper}=show(()=>Promise.resolve(trainer));await flushPromises()
 const button=wrapper.get('button').element
 await wrapper.get('button').trigger('click');await flushPromises()
 expect(wrapper.text()).toBe('Раунд 1')
 expect(wrapper.get('button').element).toBe(button)
 expect(setups).toHaveBeenCalledOnce();expect(unmount).not.toHaveBeenCalled()
 expect(log).toHaveBeenCalledExactlyOnceWith('[screen] Action failed')
})
it('shows the error screen for a setup failure',async()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{})
 const broken=defineComponent({setup(){throw new Error('example failure')}})
 const {wrapper}=show(()=>Promise.resolve(broken));await flushPromises()
 expect(wrapper.text()).toContain('Что-то сломалось')
 expect(log).toHaveBeenCalledExactlyOnceWith('[screen] Rendering failed')
})
it('shows the error screen for a component update failure during DOM patching',async()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{})
 const screen=defineComponent({setup(){
  const count=ref(0)
  return ()=>h('button',{'data-phase':String(count.value),onClick:()=>count.value++},'Раунд '+count.value)
 }})
 const {wrapper}=show(()=>Promise.resolve(screen));await flushPromises()
 const original=globalThis.Element.prototype.setAttribute
 vi.spyOn(globalThis.Element.prototype,'setAttribute').mockImplementation(function(this:globalThis.Element,name,value){
  if(name==='data-phase'&&value==='1')throw new Error('example patch failure')
  original.call(this,name,value)
 })
 await wrapper.get('button').trigger('click');await flushPromises()
 expect(wrapper.text()).toContain('Что-то сломалось')
 expect(log).toHaveBeenCalledExactlyOnceWith('[screen] Rendering failed')
})
it('classifies production info codes independently of component rendering',()=>{
 expect([ErrorCodes.SETUP_FUNCTION,ErrorCodes.RENDER_FUNCTION,ErrorCodes.COMPONENT_UPDATE,ErrorCodes.ASYNC_COMPONENT_LOADER]).toEqual([0,1,15,13])
 for(let code=0;code<=16;code++){
  expect(classifyScreenError('https://vuejs.org/error-reference/#runtime-'+code)).toBe([0,1,15].includes(code)?'render':code===13?'load':'action')
 }
 for(const code of ['m','u','bu','um','ec','unknown'])expect(classifyScreenError('https://vuejs.org/error-reference/#runtime-'+code)).toBe('action')
})
it('classifies dev info strings, preserving other lifecycle and action errors',()=>{
 for(const info of ['setup function','render function','component update'])expect(classifyScreenError(info)).toBe('render')
 expect(classifyScreenError('async component loader')).toBe('load')
 for(const info of ['native event handler','component event handler','watcher getter','watcher callback','watcher cleanup function','transition hook','updated','mounted hook','scheduler flush','unknown'])expect(classifyScreenError(info)).toBe('action')
})
