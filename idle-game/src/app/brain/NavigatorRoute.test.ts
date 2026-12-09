import { flushPromises,mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { navigatorEngine,practiceSeed } from '../../meta'
import NavigatorRoute from './NavigatorRoute.vue'
import { trainerFixture } from './trainer-test-fixture'
it('lazily opens the module and submits six completed attempts through the training adapter',async()=>{
 const {pinia,state,submitRound}=trainerFixture('navigator')
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']})
 const round=navigatorEngine.generate(practiceSeed(state),1,10)
 const w=mount(NavigatorRoute,{props:{submitRound},global:{plugins:[pinia]}})
 const button=(text:string)=>w.findAll('button').find(row=>row.text()===text)!
 try{
  await vi.dynamicImportSettled();await flushPromises()
  expect(w.text()).toContain('Запомни маршрут корабля')
  await button('Начать').trigger('click')
  for(let index=0;index<6;index++){
   await button('Смотреть маршрут').trigger('click')
   const length=Math.min(round.maxLength,round.startLength+index)
   await vi.advanceTimersByTimeAsync(length*850)
   for(const id of round.plans[index]!.sequence.slice(0,length))await w.get(`[aria-label="Маяк ${id+1}"]`).trigger('click')
   await button(index===5?'Результат':'Следующая попытка').trigger('click')
  }
  await flushPromises()
  expect(submitRound).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({rank:1,difficulty:10,q:1,passedAntiAfk:true,interrupted:false}))
  expect(w.emitted('complete')).toEqual([[submitRound.mock.calls[0]![0]]])
 }finally{w.unmount();vi.useRealTimers()}
})
it('interrupts the module on hidden visibility and never submits an unfinished round',async()=>{
 const {pinia,submitRound}=trainerFixture('navigator')
 const w=mount(NavigatorRoute,{props:{submitRound},global:{plugins:[pinia]}})
 try{
  await vi.dynamicImportSettled();await flushPromises()
  await w.findAll('button').find(row=>row.text()==='Начать')!.trigger('click')
  await w.findAll('button').find(row=>row.text()==='Смотреть маршрут')!.trigger('click')
  vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'));await flushPromises()
  expect(w.text()).toContain('Раунд прерван');expect(submitRound).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(20000)
  expect(w.text()).toContain('Раунд прерван');expect(submitRound).not.toHaveBeenCalled()
 }finally{w.unmount();vi.restoreAllMocks();vi.useRealTimers()}
})
