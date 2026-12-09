import { applyCommand,type SaveState,type FeedDay } from '../../meta'
import type { GameFeed } from '../../infra'
export const summaryRows=[
 {id:'bedtime',label:'Отбой'},{id:'wake',label:'Подъём'},{id:'workout',label:'Штанга'},
 {id:'record',label:'Рекорд'},{id:'pushups',label:'Отжимания'},{id:'squats',label:'Приседания'},{id:'habits',label:'Привычки'},{id:'task',label:'Дело дня'},
] as const
export type SummaryRow=typeof summaryRows[number]['id']
export function activityStatus(feed:FeedDay,today:boolean,row:SummaryRow){
 if(row==='pushups'||row==='squats')return (feed[row]??0)>0?{color:'green',label:'Записано'}:{color:'gray',label:'Не отмечено'}
 const done={wake:feed.sleep_logged&&feed.wake_before_target===true,bedtime:feed.sleep_logged&&feed.bed_before_target,workout:feed.workout_done,
  record:feed.workout_is_pr,habits:feed.habits_total>0&&feed.habits_done===feed.habits_total,task:feed.main_task_done}[row]
 if(done)return {color:'green',label:'Сделано'}
 const optional=row==='workout'||row==='record'||(row==='habits'&&feed.habits_total===0)
 const missed=!optional&&(!today||((row==='bedtime'||row==='wake')&&feed.sleep_logged))
 return missed?{color:'red',label:'Упущено'}:{color:'gray',label:optional?'Не отмечено':'Ещё можно сделать'}
}
export function availableClaims(state:SaveState|null,feed:GameFeed|null){
 if(!state||!feed)return false
 return [feed.yesterday,feed.today].some(day=>{
  const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:feed.today.day,claimed:[]},state.lastSeenNowMs)
  return result.ok&&result.value.claims.length>0
 })
}
export function dayClaimed(state:SaveState|null,feed:GameFeed,day:FeedDay){
 if(!state)return false
 const received=['sleep','bedtime','barbell','barbell-pr','pushups','squats','habits','main-task'].some(key=>(state.localClaims[key+':'+day.day]??0)>0)||(state.chest.log[day.day]?.length??0)>0
 if(!received)return false
 const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:feed.today.day,claimed:[]},state.lastSeenNowMs)
 return result.ok&&result.value.claims.length===0
}
