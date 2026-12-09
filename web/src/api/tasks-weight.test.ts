import { expect,it } from 'vitest'
import { mapSnapshot } from './today'
const task={id:'task-a',title:'Дело А',is_main:true,done_at:'2026-12-09T10:00:00Z',timer_started_at:null,plan_min:null,fact_min:null}
const raw={date:'2026-12-09',today:'2026-12-09',server_now:'2026-12-09T12:00:00Z',local_time:'12:00:00',ratings_available:false,
 settings:{timezone:'UTC',day_boundary_hour:4,target_bedtime:'23:00'},day:null,sleep:null,rings:{tasks:1,sleep:0,pills:0,trackers:0},trackers:[],tasks:[task],inbox:[],actions:[],action_axis_end:1680}
it('maps task weights and the selected day main-task flag, with old-response defaults',()=>{
 const modern=mapSnapshot({...raw,main_task_done:true,tasks:[{...task,weight:3}]})
 expect(modern.mainTaskDone).toBe(true);expect(modern.tasks[0]?.weight).toBe(3)
 const old=mapSnapshot(raw)
 expect(old.mainTaskDone).toBe(false);expect(old.tasks[0]?.weight).toBe(1)
 for(const weight of [0,4,1.5,Infinity,'2'])expect(()=>mapSnapshot({...raw,tasks:[{...task,weight}]})).toThrow()
})
