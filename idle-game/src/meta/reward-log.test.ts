import { expect,it } from 'vitest'
import { applyCommand,createInitialState,appendRewardLog,receivedItems,economyConfig,currencies,zeroAmounts,type FeedDay,type SaveState,type Command } from './index'
import { dayFromOrdinal,dayOrdinal } from '../core'
const day='2026-12-09'
const feed:FeedDay={day,pushups:20,squats:15,sleep_logged:true,bed_before_target:true,wake_before_target:true,sleep_week:7,workout_done:true,workout_is_pr:true,main_task_done:true,habits_done:1,habits_total:2,habits_points_done:1,habits_points_total:3}
function run(state:SaveState,command:Command,date=day,time=1000){const out=applyCommand(state,command,time,economyConfig,date);if(!out.ok)throw Error(out.error);return out.value}
const claim=(facts=feed):Command=>({type:'CLAIM_SHTAB_DAY',day:facts.day,serverToday:day,feedDay:facts,claimed:[]})
it('splits all Shtab causes into actual wallet receipts and aggregates a repetition top-up',()=>{
 const before=createInitialState(1,0);before.pendingFractions={credits:.9,heroXp:.7,essence:.4,crystals:.6}
 const out=run(before,claim()),rows=out.state.rewardLog
 expect(rows.map(row=>row.source)).toEqual(expect.arrayContaining(['bedtime','sleep','ideal-sleep','sleep-week','barbell','barbell-pr','main-task','habits','pushups','squats']))
 for(const currency of currencies){
  expect(rows.reduce((sum,row)=>sum+row.amounts[currency],0)).toBe(out.state.balances[currency]-before.balances[currency])
  expect(rows.every(row=>Number.isInteger(row.amounts[currency]))).toBe(true)
 }
 const twice=run(out.state,claim());expect(twice.state.rewardLog).toEqual(rows)
 const topped=run(twice.state,claim({...feed,pushups:35}))
 expect(topped.state.rewardLog.find(row=>row.source==='pushups')).toMatchObject({count:2,amounts:{crystals:35}})
 expect(before.rewardLog).toEqual([])
})
it('keeps fact days separate and moves to a new receipt day',()=>{
 let state=createInitialState(1,0)
 state=run(state,claim({...feed,day:'2026-12-08'})).state
 state=run(state,claim()).state
 expect(state.rewardLog.filter(row=>row.source==='pushups')).toHaveLength(2)
 const next='2026-12-10',out=run(state,{type:'daily-login'},next)
 expect(out.state.rewardLog.find(row=>row.source==='daily-login')?.day).toBe(next)
})
it('keeps the last thirty receipt days and at most 400 records',()=>{
 const state=createInitialState(1,0)
 for(let n=0;n<401;n++)appendRewardLog(state,{day,source:'future-'+n,count:1,lastAtMs:n,amounts:{...zeroAmounts(),crystals:1},items:[]})
 expect(state.rewardLog).toHaveLength(400)
 expect(state.rewardLog.some(row=>row.source==='future-0')).toBe(false)
 appendRewardLog(state,{day:dayFromOrdinal(dayOrdinal(day)+29),source:'future',count:1,lastAtMs:500,amounts:{...zeroAmounts(),crystals:1},items:[]})
 expect(state.rewardLog.some(row=>row.day===day)).toBe(true)
 appendRewardLog(state,{day:dayFromOrdinal(dayOrdinal(day)+30),source:'future',count:1,lastAtMs:501,amounts:{...zeroAmounts(),crystals:1},items:[]})
 expect(state.rewardLog.some(row=>row.day===day)).toBe(false)
})
it('logs collected interest and gifts, excludes principal and reset refunds',()=>{
 const state=createInitialState(1,0)
 state.safe={...state.safe,principal:100,weekStart:day,lastDay:day,lastNight:day,ready:15}
 const nights={today:{day,sleep_logged:false,bed_before_target:false},yesterday:{day:'2026-12-08',sleep_logged:false,bed_before_target:false}}
 const interest=run(state,{type:'safe-collect',feed:nights})
 expect(interest.state.rewardLog).toMatchObject([{source:'safe-interest',amounts:{crystals:15}}])
 const withdrawn=run(interest.state,{type:'safe-withdraw',feed:nights})
 expect(withdrawn.state.rewardLog).toEqual(interest.state.rewardLog)
 const gift=run(withdrawn.state,{type:'open-gifts'})
 expect(gift.state.rewardLog.find(row=>row.source==='gifts')).toMatchObject({amounts:{crystals:300},items:[{id:'ticket',count:1}]})
})
it('aggregates repeated campaign rewards and item receipts into a source/day row',()=>{
 const state=createInitialState(1,0)
 for(let n=0;n<3;n++)appendRewardLog(state,{day,source:'campaign',count:1,lastAtMs:n,amounts:{...zeroAmounts(),credits:10},items:[{kind:'equipment',id:'rare:weapon',count:1}]})
 expect(state.rewardLog).toMatchObject([{source:'campaign',count:3,amounts:{credits:30},items:[{count:3}]}])
})
it('measures a serialized save with four hundred populated records below the server cap',()=>{
 const state=createInitialState(1,0)
 for(let n=0;n<400;n++)appendRewardLog(state,{day:dayFromOrdinal(dayOrdinal(day)-n%30),source:'source-'+Math.floor(n/30),count:6,lastAtMs:1796817600000+n,amounts:{credits:12345,heroXp:6789,essence:234,crystals:150},factDay:'2026-11-01',items:[{kind:'item',id:'capsule-8',count:2},{kind:'hero',id:'lyra',count:1}]})
 expect(state.rewardLog).toHaveLength(400)
 const bytes=new TextEncoder().encode(JSON.stringify(state)).length
 expect(bytes).toBeLessThan(524288)
})
it('does not record invested resources returned by a hero reset',()=>{
 const state=createInitialState(1,0)
 state.heroes.lyra={level:2,stars:1,breakthroughs:[],invested:{credits:10,heroXp:20,essence:1}}
 const out=run(state,{type:'hero-reset',id:'lyra'})
 expect(out.state.balances).toMatchObject({credits:10,heroXp:20,essence:1})
 expect(out.state.rewardLog).toEqual([])
})
it('groups identical received equipment in the same reward entry',()=>{
 const state=createInitialState(1,0),after=createInitialState(1,0)
 after.equipment.items=[{id:'eq-1',slot:'weapon',rarity:'rare',level:0,tier:0,investedXp:0},{id:'eq-2',slot:'weapon',rarity:'rare',level:0,tier:0,investedXp:0}]
 expect(receivedItems(state,after)).toEqual([{kind:'equipment',id:'rare:weapon',count:2}])
})
