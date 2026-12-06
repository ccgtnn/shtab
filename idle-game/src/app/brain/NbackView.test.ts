import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { nbackEngine,nbackTarget } from '../../engines'
import { practiceSeed } from '../../meta'
import NbackView from './NbackView.vue'
import { trainerFixture } from './trainer-test-fixture'
it('starts from rules, responds to true matches and completes once with q',async()=>{
  const {pinia,state,submitRound}=trainerFixture('nback')
  const round=nbackEngine.generate(practiceSeed(state),1,10)
  const w=mount(NbackView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    expect(w.find('.brain-rules').exists()).toBe(true)
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    expect(w.get('.nback-answer').attributes('disabled')).toBeDefined()
    for(let index=0;index<round.stimuli.length;index++){
      await vi.advanceTimersByTimeAsync(100)
      if(nbackTarget(round,index,'position')){
        await w.get('.nback-answer').trigger('pointerdown')
        expect(w.get('.nback-answer').classes()).toContain('pressed')
      }
      await vi.advanceTimersByTimeAsync(round.intervalMs-100)
      await w.vm.$nextTick()
    }
    expect(w.text()).toContain('Результат')
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(submitRound).toHaveBeenCalledWith(expect.objectContaining({q:1,passedAntiAfk:true}))
    expect(w.emitted('complete')).toEqual([[submitRound.mock.calls[0]![0]]])
  }finally{w.unmount();vi.useRealTimers()}
})
it('clears both stimulus timers on unmount',async()=>{
  const {pinia,submitRound}=trainerFixture('nback')
  const w=mount(NbackView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    expect(vi.getTimerCount()).toBe(2)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(100000)
    expect(submitRound).not.toHaveBeenCalled()
  }finally{vi.useRealTimers()}
})
