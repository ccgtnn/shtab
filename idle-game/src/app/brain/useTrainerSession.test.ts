import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { defineComponent } from 'vue'
import { useTrainerSession } from './useTrainerSession'
import { trainerFixture } from './trainer-test-fixture'
it('owns phases, timers, duration, completion and stale generation cleanup',async()=>{
  const {pinia,submitRound}=trainerFixture('stroop')
  const complete=vi.fn(),reset=vi.fn(),tick=vi.fn()
  let session!:ReturnType<typeof useTrainerSession>
  const w=mount(defineComponent({setup(){
    session=useTrainerSession('stroop',()=>submitRound,complete,['playing'],reset)
    return ()=>null
  }}),{global:{plugins:[pinia]}})
  try{
    expect(session.phase.value).toBe('rules')
    expect(session.begin()).not.toBeNull()
    session.captureDay();session.phase.value='playing';session.startClock()
    session.interval('tick',tick,100);session.timeout('hide',tick,500)
    await vi.advanceTimersByTimeAsync(250)
    expect(tick).toHaveBeenCalledTimes(2)
    session.clearTimers()
    const token=session.generation
    await session.finish(token,{rank:1,difficulty:10},{q:.8,passedAntiAfk:true})
    expect(session.phase.value).toBe('result')
    expect(session.saving.value).toBe(false)
    expect(complete).toHaveBeenCalledWith({rank:1,difficulty:10,q:.8,passedAntiAfk:true,durationMs:250,interrupted:false})
    expect(submitRound).toHaveBeenCalledTimes(1)
    await session.finish(token,{rank:1,difficulty:10},{q:1,passedAntiAfk:true})
    expect(submitRound).toHaveBeenCalledTimes(1)
    session.begin();session.phase.value='playing';session.interval('tick',tick,100)
    const current=session.generation
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(session.generation).toBeGreaterThan(current)
    await session.finish(current,{rank:1,difficulty:10},{q:1,passedAntiAfk:true})
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(reset).toHaveBeenCalled()
  }finally{vi.useRealTimers()}
})
