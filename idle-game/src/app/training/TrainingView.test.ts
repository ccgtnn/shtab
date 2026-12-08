import { flushPromises,mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect,it,vi } from 'vitest'
import { defineComponent,h,ref } from 'vue'
import { createInitialState } from '../../meta'
import { gameDayKeyFallback } from '../../core'
import { useGameStore } from '../store'
import { screenRecoveryKey } from '../screen-recovery'
import TrainingView from './TrainingView.vue'
vi.mock('../brain/StroopView.vue',()=>{throw new Error('unavailable chunk')})
it('a nested trainer failure and returning home preserve the started training and recorded rounds',async()=>{
 const pinia=createPinia(),game=useGameStore(pinia),day=gameDayKeyFallback(0)
 const state=createInitialState(42,0)
 state.training={id:'example-training',day,zone:'morning',attempt:1,games:['memory','stroop'],rounds:[{game:'memory',rank:1,difficulty:10,q:0.7,passedAntiAfk:true,durationMs:1000}],reward:null}
 game.view={...game.view,state}
 const before=JSON.stringify(game.view.state),dispatch=vi.spyOn(game,'dispatch'),page=ref('training')
 const home=vi.fn(()=>{page.value='home'})
 const wrapper=mount(defineComponent({setup:()=>()=>page.value==='training'?h(TrainingView,{day}):h('p','Главная')}),{global:{plugins:[pinia],provide:{[screenRecoveryKey as symbol]:{home,refresh:vi.fn()}}}})
 try{
  await vi.dynamicImportSettled();await flushPromises()
  expect(wrapper.text()).toContain('Вышла новая версия?')
  await wrapper.get('.failure-home').trigger('click')
  expect(wrapper.text()).toBe('Главная');expect(home).toHaveBeenCalledOnce()
  expect(JSON.stringify(game.view.state)).toBe(before);expect(dispatch).not.toHaveBeenCalled()
 }finally{wrapper.unmount()}
})
