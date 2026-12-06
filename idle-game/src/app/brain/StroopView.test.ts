import { mount,flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect,it,vi } from 'vitest'
import { createInitialState,practiceSeed } from '../../meta'
import { stroopEngine,stroopCorrect,stroopRedCount } from '../../engines'
import { useGameStore } from '../store'
import StroopView from './StroopView.vue'

function setup(rank:number){
  vi.useFakeTimers()
  const pinia=createPinia(),game=useGameStore(pinia)
  const state=createInitialState(42,0)
  state.brain.stroop={rank,difficulty:100,lastBand:null,highStreak:0}
  game.view={...game.view,state}
  const round=stroopEngine.generate(practiceSeed(state),rank,100)
  const submitRound=vi.fn(async()=>true)
  const w=mount(StroopView,{props:{submitRound},global:{plugins:[pinia]}})
  return {w,round,submitRound}
}
it('rank four hides the word at 400ms but keeps its frame and accepts a later answer',async()=>{
  const {w,round}=setup(4)
  try{
    await w.get('.brain-rules button').trigger('click')
    await vi.advanceTimersByTimeAsync(3000)
    await w.vm.$nextTick()
    expect(w.findAll('.brain-buttons button')).toHaveLength(6)
    expect(w.find('.stroop-word-hidden').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(400);await w.vm.$nextTick()
    expect(w.find('.stroop-word-hidden').exists()).toBe(true)
    expect(w.find('.stroop-frame').exists()).toBe(true)
    await w.get('button.brain-'+stroopCorrect(round.stimuli[0]!)).trigger('pointerdown')
    await w.vm.$nextTick()
    expect(w.find('.stroop-word-hidden').exists()).toBe(false)
    expect(w.text()).toContain('2 / 24')
  }finally{w.unmount();vi.useRealTimers()}
})
it('rank five asks for the word count before submitting the completed round',async()=>{
  const {w,round,submitRound}=setup(5)
  try{
    await w.get('.brain-rules button').trigger('click')
    await vi.advanceTimersByTimeAsync(3000);await w.vm.$nextTick()
    for(const stimulus of round.stimuli){
      await vi.advanceTimersByTimeAsync(100)
      await w.get('button.brain-'+stroopCorrect(stimulus)).trigger('pointerdown')
      await w.vm.$nextTick()
    }
    expect(w.text()).toContain('Сколько раз было слово КРАСНЫЙ?')
    expect(submitRound).not.toHaveBeenCalled()
    const choices=w.findAll('.stroop-count-buttons button')
    expect(choices).toHaveLength(4)
    await choices.find(b=>Number(b.text())===stroopRedCount(round))!.trigger('click')
    await flushPromises()
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(submitRound).toHaveBeenCalledWith(expect.objectContaining({rank:5,q:1,passedAntiAfk:true}))
  }finally{w.unmount();vi.useRealTimers()}
})
