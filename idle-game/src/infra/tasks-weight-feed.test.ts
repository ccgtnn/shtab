import { expect,it } from 'vitest'
import { feedDaySchema } from './contracts'
const feed={day:'2026-12-09',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
it('accepts old feed without a weight field and validates the new unbounded uint',()=>{
 expect(feedDaySchema.parse(feed)).not.toHaveProperty('task_weight_done')
 expect(feedDaySchema.parse({...feed,task_weight_done:100}).task_weight_done).toBe(100)
 for(const task_weight_done of [-1,.5,Infinity,NaN,'1',null])expect(feedDaySchema.safeParse({...feed,task_weight_done}).success).toBe(false)
})
