import { mount } from '@vue/test-utils'
import { afterEach,expect,it,vi } from 'vitest'
import NavigatorView from './NavigatorView.vue'
import { navigatorAttempt,navigatorEngine } from './logic'
afterEach(()=>vi.useRealTimers())
function fixture(rank=1){
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']})
 const round=navigatorEngine.generate(42,rank,1)
 const w=mount(NavigatorView,{props:{start:()=>round,rank,difficulty:1,busy:false,saveError:false,interrupted:false,afterRank:rank,afterDifficulty:1}})
 const button=(text:string)=>w.findAll('button').find(row=>row.text()===text)!
 return {round,w,button}
}
it('presents six routes at 600/250 ms, draws taps and emits the replay result once',async()=>{
 const {round,w,button}=fixture()
 try{
  await button('Начать').trigger('click')
  let length=round.startLength
  for(let attempt=0;attempt<6;attempt++){
   const plan=navigatorAttempt(round,attempt,length)
   await button('Смотреть маршрут').trigger('click')
   expect(w.findAll('.flashing')).toHaveLength(1)
   expect(w.get('.navigator-beacon').attributes('disabled')).toBeDefined()
   await vi.advanceTimersByTimeAsync(599);expect(w.findAll('.flashing')).toHaveLength(1)
   await vi.advanceTimersByTimeAsync(1);expect(w.findAll('.flashing')).toHaveLength(0)
   await vi.advanceTimersByTimeAsync(plan.inputDelay-600)
   expect(w.text()).toContain('Повтори маршрут')
   for(const [i,id] of plan.expected.entries()){
    await vi.advanceTimersByTimeAsync(100)
    await w.get(`[aria-label="Маяк ${id+1}"]`).trigger('click')
    expect(w.findAll('.good')).toHaveLength(1)
    expect(w.findAll('.navigator-line')).toHaveLength(i)
   }
   expect(w.text()).toContain(`${length}/${length}`)
   await button(attempt===5?'Результат':'Следующая попытка').trigger('click')
   length=Math.min(round.maxLength,length+1)
  }
  expect(w.text()).toContain('Лучший маршрут: 5 маяков')
  const completed=w.emitted('complete')!
  expect(completed).toHaveLength(1)
  expect(completed[0]![1]).toMatchObject({q:1,passedAntiAfk:true})
  expect(vi.getTimerCount()).toBe(0)
 }finally{w.unmount()}
})
it('shows a red decoy, scores the first error, and warns about reverse order before preview',async()=>{
 const {round,w,button}=fixture(4)
 try{
  await button('Начать').trigger('click')
  const plan=navigatorAttempt(round,0,round.startLength)
  await button('Смотреть маршрут').trigger('click')
  for(let i=0;i<plan.flashes.length;i++){
   expect(w.findAll('.decoy')).toHaveLength(plan.flashes[i]!.false?1:0)
   await vi.advanceTimersByTimeAsync(850)
  }
  await w.get(`[aria-label="Маяк ${plan.expected[0]!+1}"]`).trigger('click')
  await w.get(`[aria-label="Маяк ${plan.flashes.find(row=>row.false)!.beacon+1}"]`).trigger('click')
  expect(w.findAll('.bad')).toHaveLength(1);expect(w.text()).toContain('1/5')
  await button('Следующая попытка').trigger('click')
  await button('Смотреть маршрут').trigger('click');await vi.advanceTimersByTimeAsync(navigatorAttempt(round,1,5).inputDelay+20000)
  await button('Следующая попытка').trigger('click')
  expect(w.text()).toContain('↺ В обратном порядке')
 }finally{w.unmount()}
})
it('fails exactly after 20 idle seconds, interrupts and clears timers on unmount',async()=>{
 const {round,w,button}=fixture()
 await button('Начать').trigger('click');await button('Смотреть маршрут').trigger('click')
 await vi.advanceTimersByTimeAsync(navigatorAttempt(round,0,round.startLength).inputDelay+19999)
 expect(w.text()).not.toContain('0/3')
 await vi.advanceTimersByTimeAsync(1)
 expect(w.text()).toContain('0/3');expect(w.text()).toContain('20 секунд без ввода')
 await button('Следующая попытка').trigger('click');await button('Смотреть маршрут').trigger('click')
 await w.setProps({interrupted:true});expect(w.text()).toContain('Раунд прерван')
 expect(vi.getTimerCount()).toBe(0);expect(w.emitted('complete')).toBeUndefined()
 w.unmount();expect(vi.getTimerCount()).toBe(0)
})
