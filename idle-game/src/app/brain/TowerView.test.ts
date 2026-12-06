import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { towerEngine,TOWER_PREVIEW_MS } from '../../engines'
import { towerDistances,towerKey,towerMove } from '../../core'
import { practiceSeed } from '../../meta'
import TowerView from './TowerView.vue'
import { trainerFixture } from './trainer-test-fixture'
it('starts from rules, moves a ball and completes all six optimal tasks with q',async()=>{
  const {pinia,state,submitRound}=trainerFixture('tower',4)
  const round=towerEngine.generate(practiceSeed(state),4,10)
  const w=mount(TowerView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    expect(w.find('.brain-rules').exists()).toBe(true)
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    for(const task of round.tasks){
      await vi.advanceTimersByTimeAsync(TOWER_PREVIEW_MS)
      let board=task.start
      const distances=towerDistances(task.goal,round.capacity)
      while(towerKey(board)!==towerKey(task.goal)){
        const distance=distances.get(towerKey(board))!
        let moved=false
        outer:for(let from=0;from<round.capacity.length;from++)for(let to=0;to<round.capacity.length;to++){
          const next=towerMove(board,round.capacity,from,to)
          if(next&&distances.get(towerKey(next))===distance-1){
            await vi.advanceTimersByTimeAsync(100)
            await w.findAll('button.tower-peg')[from]!.trigger('pointerdown')
            await w.findAll('button.tower-peg')[to]!.trigger('pointerdown')
            board=next;moved=true;break outer
          }
        }
        expect(moved).toBe(true)
      }
      expect(w.text()).toContain('Решено!')
      await w.get('.tower-field > button.ship-button').trigger('click')
      await w.vm.$nextTick()
    }
    expect(w.text()).toContain('Результат')
    expect(submitRound).toHaveBeenCalledTimes(1)
    expect(submitRound).toHaveBeenCalledWith(expect.objectContaining({q:1,passedAntiAfk:true}))
    expect(w.emitted('complete')).toEqual([[submitRound.mock.calls[0]![0]]])
  }finally{w.unmount();vi.useRealTimers()}
})
it('clears the memory preview timer on unmount',async()=>{
  const {pinia,submitRound}=trainerFixture('tower',4)
  const w=mount(TowerView,{props:{submitRound},global:{plugins:[pinia]}})
  try{
    await w.get('.brain-rules button').trigger('click');await w.vm.$nextTick()
    expect(vi.getTimerCount()).toBe(1)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(TOWER_PREVIEW_MS)
    expect(submitRound).not.toHaveBeenCalled()
  }finally{vi.useRealTimers()}
})
