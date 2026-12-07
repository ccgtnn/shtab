import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { applyCommand,createInitialState,type FeedDay } from '../../meta'
import ShtabSummary from './ShtabSummary.vue'
it('renders yesterday and today independently and marks acknowledged days',()=>{
 const yesterday:FeedDay={day:'2026-12-06',sleep_logged:true,bed_before_target:true,workout_done:true,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 const today={...yesterday,day:'2026-12-07',workout_done:false}
 const result=applyCommand(createInitialState(1,0),{type:'CLAIM_SHTAB_DAY',day:yesterday.day,feedDay:yesterday,serverToday:today.day,claimed:[]},0)
 if(!result.ok)throw Error(result.error)
 const w=mount(ShtabSummary,{props:{feed:{today,yesterday,server_now_ms:0},state:result.value.state}})
 const columns=w.findAll('.shtab-columns section')
 expect(columns[0]?.text()).toContain('Вчера')
 expect(columns[0]?.text()).toContain('забрано')
 expect(columns[0]?.text()).toContain('Идеальный сон +250 💎')
 expect(columns[1]?.text()).toContain('Идеальный сон +250 💎')
 expect(columns[1]?.text()).toContain('Сегодня')
 expect(columns[1]?.text()).not.toContain('забрано')
 expect(columns[0]?.findAll('dd')[2]?.text()).toBe('✓')
 expect(columns[1]?.findAll('dd')[2]?.text()).toBe('—')
})
