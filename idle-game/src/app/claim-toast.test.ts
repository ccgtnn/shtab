import { expect,it } from 'vitest'
import { applyCommand,createInitialState,type FeedDay } from '../meta'
import { claimToast } from './claim-toast'
it('labels yesterday rewards and uses the credited barbell streak multiplier',()=>{
 const feedDay:FeedDay={day:'2026-12-06',sleep_logged:false,bed_before_target:false,workout_done:true,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 const cmd={type:'CLAIM_SHTAB_DAY',day:feedDay.day,feedDay,serverToday:'2026-12-07',claimed:[]} as const
 const result=applyCommand(createInitialState(1,0),{...cmd,claimed:[]},0)
 if(!result.ok)throw Error(result.error)
 const message=claimToast(result.value.state,result.value.claims,[{...cmd,claimed:[]}],'2026-12-07')
 expect(message).toContain('Сундук +2: штанга (вчера)')
 expect(message).toContain('+1030 💎 за штангу (вчера)')
 expect(claimToast(result.value.state,result.value.claims,[{...cmd,claimed:[]}],feedDay.day)).not.toContain('(вчера)')
})
