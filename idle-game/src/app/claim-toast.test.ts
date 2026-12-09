import { expect,it } from 'vitest'
import { applyCommand,createInitialState,type FeedDay,type Command } from '../meta'
import { claimToast } from './claim-toast'
it('labels yesterday rewards and uses the credited barbell streak multiplier',()=>{
 const feedDay:FeedDay={day:'2026-12-06',sleep_logged:false,bed_before_target:false,workout_done:true,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 const cmd={type:'CLAIM_SHTAB_DAY',day:feedDay.day,feedDay,serverToday:'2026-12-07',claimed:[]} as const
 const result=applyCommand(createInitialState(1,0),{...cmd,claimed:[]},0)
 if(!result.ok)throw Error(result.error)
 const message=claimToast(result.value.state,result.value.claims,[{...cmd,claimed:[]}],'2026-12-07')
 expect(message).toContain('Сундук +2: штанга (вчера)')
 expect(message).toContain('+412 💎 за штангу (вчера)')
 expect(claimToast(result.value.state,result.value.claims,[{...cmd,claimed:[]}],feedDay.day)).not.toContain('(вчера)')
})

it('notifies once about the ideal-sleep crystals and omits them for a legacy receipt',()=>{
 const day='2026-12-06'
 const feedDay:FeedDay={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:false,workout_is_pr:false,
   habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 const command={type:'CLAIM_SHTAB_DAY' as const,day,feedDay,serverToday:'2026-12-07',claimed:[]}
 const result=applyCommand(createInitialState(42,0),command,0)
 if(!result.ok)throw Error(result.error)
 const {state,claims}=result.value
 expect(claimToast(state,claims,[command,command],command.serverToday).match(/Идеальный сон \+250 💎 \(вчера\)/g)).toHaveLength(1)
 expect(claimToast(state,claims,[command],command.serverToday,19)).not.toContain('Идеальный сон +250')
})
it('reports the configured main-task and weekly rewards',()=>{
 const day='2026-12-12',feedDay:FeedDay={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,sleep_week:5,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true}
 const cmd={type:'CLAIM_SHTAB_DAY' as const,day,feedDay,serverToday:day,claimed:[]},out=applyCommand(createInitialState(1,0),cmd,0)
 if(!out.ok)throw Error(out.error)
 const text=claimToast(out.value.state,out.value.claims,[cmd],day)
 expect(text).toContain('+400 💎 за главное дело');expect(text).toContain('5 ночей вовремя на этой неделе: +2 000 💎')
})
it.each([[3,'3 ночи'],[5,'5 ночей'],[7,'7 ночей']] as const)('declines the weekly toast for %s nights',(count,phrase)=>{
 const day='2026-12-13',state=createInitialState(42,0)
 const feedDay:FeedDay={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,sleep_week:count,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}
 const cmd={type:'CLAIM_SHTAB_DAY' as const,day,feedDay,serverToday:day,claimed:[]}
 expect(claimToast(state,[{key:'sleep-week-'+count+':'+day,day}],[cmd],day)).toContain(phrase+' вовремя на этой неделе:')
})
it('reports only new repetition crystals on top-up',()=>{
 const day='2026-12-09',state=createInitialState(1,0)
 const feedDay:FeedDay={day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false,pushups:35,squats:15}
 const command:Command={type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay,claimed:[]}
 const paid=[{key:'pushups:'+day,ratio:20/200}]
 const result=applyCommand(state,{...command,claimed:paid},0)
 if(!result.ok)throw Error(result.error)
 expect(claimToast(result.value.state,result.value.claims,[command],day,25,paid)).toBe('+15 💎 за отжимания · +15 💎 за приседания')
})
