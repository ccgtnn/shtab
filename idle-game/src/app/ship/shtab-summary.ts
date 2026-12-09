import { applyCommand,type SaveState,type FeedDay } from '../../meta'
import type { GameFeed } from '../../infra'
export const summaryRows=[
 {id:'bedtime',label:'Отбой'},{id:'wake',label:'Подъём'},{id:'workout',label:'Штанга'},
 {id:'record',label:'Рекорд'},{id:'pushups',label:'Отжимания'},{id:'squats',label:'Приседания'},{id:'habits',label:'Привычки'},{id:'tasks',label:'Дела'},{id:'task',label:'Дело дня'},
] as const
export type SummaryRow=typeof summaryRows[number]['id']
export function activityStatus(feed:FeedDay|null,_today:boolean,row:SummaryRow,claimed=false,serverToday?:string){
 if(!feed||(serverToday&&feed.day>serverToday)||
  ((row==='pushups'||row==='squats')&&feed[row]===undefined)||
  (row==='tasks'&&feed.task_weight_done===undefined)||(row==='wake'&&feed.wake_before_target===undefined)||
  (row==='habits'&&feed.habits_total===0))return {color:'gray',label:'Нет данных'}
 const done=row==='pushups'||row==='squats'?(feed[row]??0)>0:row==='tasks'?(feed.task_weight_done??0)>0:
  {wake:feed.sleep_logged&&feed.wake_before_target===true,bedtime:feed.sleep_logged&&feed.bed_before_target,
   workout:feed.workout_done,record:feed.workout_is_pr,habits:feed.habits_total>0&&feed.habits_done===feed.habits_total,task:feed.main_task_done}[row]
 if(done)return claimed?{color:'green',label:'Сделано'}:{color:'yellow',label:'ждёт получения'}
 return {color:'red',label:'Не выполнено'}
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
 const received=['sleep','bedtime','barbell','barbell-pr','pushups','squats','tasks-weight','habits','main-task'].some(key=>(state.localClaims[key+':'+day.day]??0)>0)||(state.chest.log[day.day]?.length??0)>0
 if(!received)return false
 const result=applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:day.day,feedDay:day,serverToday:feed.today.day,claimed:[]},state.lastSeenNowMs)
 return result.ok&&result.value.claims.length===0
}
