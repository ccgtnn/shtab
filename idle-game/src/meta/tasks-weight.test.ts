import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,type FeedDay,type SaveState } from './index'
const day='2026-12-09'
const feed:FeedDay={day,sleep_logged:false,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
function claim(state:SaveState,weight?:number,claimed:{key:string;ratio:number}[]=[]){
 const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day,feedDay:{...feed,...weight===undefined?{}:{task_weight_done:weight}},serverToday:day,claimed},0)
 if(!result.ok)throw Error(result.error)
 return result.value
}
it('pays only incremental ordinary task weight, caps at twelve and keeps main-task rewards separate',()=>{
 const state=createInitialState(42,0),before=JSON.stringify(state)
 const first=claim(state,1)
 expect(first.reward.crystals).toBe(50);expect(first.claims).toEqual([{key:'tasks-weight:'+day,day,ratio:1/12}])
 expect(first.state.rewardLog[0]).toMatchObject({source:'tasks-weight',amounts:{crystals:50}})
 expect(claim(first.state,1).reward.crystals).toBe(0)
 const partial=claim(first.state,7)
 expect(partial.reward.crystals).toBe(300)
 const capped=claim(partial.state,100)
 expect(capped.reward.crystals).toBe(250);expect(capped.state.localClaims['tasks-weight:'+day]).toBe(1)
 expect(claim(capped.state,2).claims).toEqual([])
 expect(JSON.stringify(state)).toBe(before)
 const main=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day,feedDay:{...feed,task_weight_done:12,main_task_done:true},serverToday:day,claimed:[]},0)
 if(!main.ok)throw Error(main.error)
 expect(main.value.reward.crystals).toBe(600+economyConfig.mainTask.crystals)
})
it('uses paid server ratios, accepts legacy feed as zero and rejects invalid weights',()=>{
 const state=createInitialState(42,0)
 expect(claim(state).reward.crystals).toBe(0)
 expect(claim(state,0).claims).toEqual([])
 expect(claim(state,5,[{key:'tasks-weight:'+day,ratio:3/12}]).reward.crystals).toBe(100)
 for(const task_weight_done of [-1,.5,Infinity,NaN]){
  const invalid={...feed,task_weight_done}
  expect(applyCommand(state,{type:'CLAIM_SHTAB_DAY',day,feedDay:invalid,serverToday:day,claimed:[]},0).ok).toBe(false)
 }
})
