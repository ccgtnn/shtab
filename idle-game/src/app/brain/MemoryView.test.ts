import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { memoryEngine } from '../../engines'
import { practiceSeed } from '../../meta'
import MemoryView from './MemoryView.vue'
import { trainerFixture } from './trainer-test-fixture'
it('starts from rules, matches pairs and completes once with q',async()=>{
  const {pinia,state,submitRound}=trainerFixture('memory')
  const round=memoryEngine.generate(practiceSeed(state),1,10)
  const w=mount(MemoryView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    expect(w.find('.brain-rules').exists()).toBe(true)
    await w.get('.brain-rules button').trigger('click')
    for(let group=0;group<round.cards.length/2;group++){
      for(const index of round.cards.flatMap((c,i)=>c.group===group?[i]:[])){
        await vi.advanceTimersByTimeAsync(100)
        await w.findAll('.memory-card')[index]!.trigger('pointerdown')
      }
      if(group===0)expect(w.findAll('.memory-card.found')).toHaveLength(2)
    }
    expect(w.text()).toContain('Результат')
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(submitRound).toHaveBeenCalledWith(expect.objectContaining({q:1,passedAntiAfk:true}))
    expect(w.emitted('complete')).toEqual([[submitRound.mock.calls[0]![0]]])
  }finally{w.unmount();vi.useRealTimers()}
})
it('clears the active interval on unmount without completing',async()=>{
  const {pinia,submitRound}=trainerFixture('memory',5)
  const w=mount(MemoryView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    await w.get('.brain-rules button').trigger('click')
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(200000)
    expect(submitRound).not.toHaveBeenCalled()
  }finally{vi.useRealTimers()}
})
