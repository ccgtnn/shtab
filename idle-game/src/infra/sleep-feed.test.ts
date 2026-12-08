import { expect,it } from 'vitest'
import { ClaimRejected,feedSchema,rpcError } from './index'
const day={day:'2026-12-08',sleep_logged:true,bed_before_target:true,sleep_streak:6,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
it('accepts old feeds without claiming wake success and preserves the new flags and targets',()=>{
 const old=feedSchema.parse({server_now_ms:0,today:day,yesterday:{...day,day:'2026-12-07'}})
 expect(old.today.wake_before_target).toBeUndefined()
 const modern=feedSchema.parse({...old,settings:{target_bedtime:'22:30:00',target_wake:'08:30:00'},today:{...day,wake_before_target:false}})
 expect(modern.today.wake_before_target).toBe(false)
 expect(modern.settings?.target_wake).toBe('08:30:00')
 expect(feedSchema.safeParse({...old,today:{...day,wake_before_target:'true'}}).success).toBe(false)
})
it('rebases a newly rejected ideal-sleep claim through the existing claim recovery path',()=>{
 expect(rpcError({code:'23514',message:'Ideal sleep requires bedtime and wake targets'})).toBeInstanceOf(ClaimRejected)
})
