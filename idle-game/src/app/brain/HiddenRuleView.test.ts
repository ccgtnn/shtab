import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { hiddenEngine,projectHiddenRule,matchingReferences,HIDDEN_TURNS,type HiddenEvent } from '../../engines'
import { practiceSeed } from '../../meta'
import HiddenRuleView from './HiddenRuleView.vue'
import { trainerFixture } from './trainer-test-fixture'
it('starts from rules, gives feedback for a correct answer and completes once with q',async()=>{
  const {pinia,state,submitRound}=trainerFixture('hiddenrule')
  const round=hiddenEngine.generate(practiceSeed(state),1,10)
  const events:HiddenEvent[]=[]
  const w=mount(HiddenRuleView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    expect(w.find('.brain-rules').exists()).toBe(true)
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    for(let index=0;index<HIDDEN_TURNS;index++){
      const p=projectHiddenRule(round,events)
      const reference=matchingReferences(round.references,p.card!,p.rule)[0]!
      await vi.advanceTimersByTimeAsync(100)
      await w.findAll('.hidden-reference')[reference]!.trigger('pointerdown')
      if(index===0)expect(w.get('.hidden-feedback').text()).toBe('✓')
      events.push({type:'stimulus',index,atMs:index*400},{type:'answer',index,reference,atMs:index*400+100})
      await vi.advanceTimersByTimeAsync(300);await w.vm.$nextTick()
    }
    expect(w.text()).toContain('Результат')
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(submitRound).toHaveBeenCalledWith(expect.objectContaining({q:1,passedAntiAfk:true}))
    expect(w.emitted('complete')).toEqual([[submitRound.mock.calls[0]![0]]])
  }finally{w.unmount();vi.useRealTimers()}
})
it('clears answer or feedback timers on unmount',async()=>{
  const {pinia,submitRound}=trainerFixture('hiddenrule')
  const w=mount(HiddenRuleView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    expect(vi.getTimerCount()).toBe(1)
    await w.get('.hidden-reference').trigger('pointerdown')
    expect(vi.getTimerCount()).toBe(1)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(100000)
    expect(submitRound).not.toHaveBeenCalled()
  }finally{vi.useRealTimers()}
})
