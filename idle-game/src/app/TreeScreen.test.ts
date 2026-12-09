import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,applyCommand,type Command } from '../meta'
import type { GameFeed } from '../infra'
import TreeScreen from './TreeScreen.vue'
it('shows ten ornaments, falls back to a gradient and dispatches only available feed days',async()=>{
 let state=createInitialState(42,0)
 const today={day:'2026-12-18',sleep_logged:true,bed_before_target:true,wake_before_target:true,main_task_done:true,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 const feed={today,yesterday:{...today,day:'2026-12-17'}} as GameFeed
 const dispatch=vi.fn(async(command:Command)=>{
  const out=applyCommand(state,command,Date.parse('2026-12-18T12:00:00Z'),undefined,today.day,false,today.day,{serverDay:today.day,today,yesterday:feed.yesterday})
  if(!out.ok)return false
  state=out.value.state;return true
 })
 const w=mount(TreeScreen,{props:{state,feed,busy:false,dispatch}})
 expect(w.findAll('.tree-ornament')).toHaveLength(10)
 expect(w.findAll('.tree-levels li')).toHaveLength(10)
 await w.get('.tree-background').trigger('error');expect(w.find('.tree-crown').exists()).toBe(true)
 await w.get('.tree-light').trigger('click');await vi.waitFor(()=>expect(dispatch).toHaveBeenCalledOnce())
 await w.setProps({state})
 expect(w.find('.tree-light').exists()).toBe(false)
 expect(w.get('.tree-breakdown').text()).toContain('Сон +15 · Главное +15')
 expect(w.findAll('.tree-ornament.lit')).toHaveLength(1)
 await w.setProps({feed:{...feed,today:{...today,day:'2027-01-01'}}})
 expect(w.find('.tree-light').exists()).toBe(false);expect(w.text()).toContain('30 / 70')
 w.unmount()
})
