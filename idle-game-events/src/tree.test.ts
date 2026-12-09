import { expect,it } from 'vitest'
import { dayFromOrdinal,dayOrdinal } from '../../idle-game/src/core'
import { initialEvents,treeAvailable,treeBreakdown,treeYear,treeStar,treeFor,lightTree,validateEvents } from './tree'
const feed=(day='2026-12-18')=>({day,sleep_logged:false,bed_before_target:false,wake_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,pushups:0,squats:0})
const facts=(today=feed())=>({serverDay:today.day,today,yesterday:feed(dayFromOrdinal(dayOrdinal(today.day)-1))})
it('uses the core conditions and the specified lights for each source',()=>{
 const day=feed()
 expect(treeAvailable(initialEvents(),day.day,facts(day))).toBeNull()
 expect(treeBreakdown({...day,bed_before_target:true})![0]!.lights).toBe(0)
 expect(treeBreakdown({...day,sleep_logged:true,bed_before_target:true})![0]!.lights).toBe(10)
 expect(treeBreakdown({...day,sleep_logged:true,bed_before_target:true,wake_before_target:true})![0]!.lights).toBe(15)
 expect(treeBreakdown({...day,main_task_done:true})![1]!.lights).toBe(15)
 expect(treeBreakdown({...day,workout_done:true})![2]!.lights).toBe(10)
 expect(treeBreakdown({...day,habits_points_done:2,habits_points_total:3})![3]!.lights).toBe(6)
 expect(treeBreakdown({...day,habits_points_done:1,habits_points_total:3})![3]!.lights).toBe(3)
 expect(treeBreakdown({...day,habits_points_done:4,habits_points_total:3})).toBeNull()
})
it.each([[4,0],[5,1],[49,9],[50,10],[400,10]])('counts combined repetitions %s as %s lights',(count,lights)=>{
 expect(treeBreakdown({...feed(),pushups:Math.floor(count!/2),squats:count!-Math.floor(count!/2)})![4]!.lights).toBe(lights)
})
it('leaves zero days unmarked, pays positive differences and rejects repeats or reductions',()=>{
 const state=initialEvents(),day=feed(),before=JSON.stringify(state)
 expect(lightTree(state,day.day,facts(day))).toBeNull()
 expect(JSON.stringify(state)).toBe(before)
 const first=lightTree(state,day.day,facts({...day,workout_done:true}))!
 expect(first.delta).toBe(10);expect(first.crystals).toBe(0)
 const better={...day,workout_done:true,main_task_done:true,sleep_logged:true,bed_before_target:true}
 const second=lightTree(first.state,day.day,facts(better))!
 expect(second.delta).toBe(25);expect(second.crystals).toBe(300)
 expect(treeFor(second.state,day.day)).toEqual({lights:35,level:1,lit:{[day.day]:35}})
 expect(lightTree(second.state,day.day,facts(better))).toBeNull()
 expect(lightTree(second.state,day.day,facts(day))).toBeNull()
 expect(JSON.stringify(state)).toBe(before)
})
it.each([['2026-12-17',null],['2026-12-18','2026'],['2026-12-31','2026'],['2027-01-01','2026'],['2027-01-14','2026'],['2027-01-15',null]])('shows the correct tree year on %s',(day,year)=>{
 expect(treeYear(day)).toBe(year)
 const f=facts({...feed(day!),main_task_done:true})
 expect(!!treeAvailable(initialEvents(),day!,f)).toBe(day!>='2026-12-18'&&day!<='2026-12-31')
})
it('allows only fresh today/yesterday inside December, with no January catch-up',()=>{
 const f=facts({...feed('2026-12-20'),main_task_done:true});f.yesterday={...feed('2026-12-19'),main_task_done:true}
 expect(treeAvailable(initialEvents(),f.yesterday.day,f)?.delta).toBe(15)
 expect(treeAvailable(initialEvents(),'2026-12-18',f)).toBeNull()
 const jan=facts(feed('2027-01-01'));jan.yesterday={...feed('2026-12-31'),main_task_done:true}
 expect(treeAvailable(initialEvents(),jan.yesterday.day,jan)).toBeNull()
})
it('grants all ten exact rewards once and keeps the star only through January 14',()=>{
 let state=initialEvents(),crystals=0
 const items:Record<string,number>={}
 for(let date=18;date<=27;date++){
  const day={...feed('2026-12-'+date),sleep_logged:true,bed_before_target:true,wake_before_target:true,main_task_done:true,workout_done:true,habits_points_done:1,habits_points_total:1,pushups:50}
  const result=lightTree(state,day.day,facts(day))!
  state=result.state;crystals+=result.crystals
  for(const [id,count] of Object.entries(result.items))items[id]=(items[id]??0)+count
  expect(validateEvents(state.data)).toBe(true)
 }
 expect(treeFor(state,'2026-12-31')?.level).toBe(10)
 expect(crystals).toBe(3100)
 expect(items).toEqual({ticket:6,'capsule-24':1,'gear-box-epic':1,'gear-box-legendary':1})
 expect(treeStar(state,'2026-12-31')).toBe(true);expect(treeStar(state,'2027-01-01')).toBe(true)
 expect(treeStar(state,'2027-01-14')).toBe(true);expect(treeStar(state,'2027-01-15')).toBe(false)
 expect(treeStar(state,'2027-12-18')).toBe(false)
})
it.each([
 [30,300,{}],[70,0,{ticket:1}],[120,0,{'capsule-24':1}],[180,500,{}],
 [250,0,{'gear-box-epic':1}],[320,0,{ticket:2}],[390,800,{}],
 [460,0,{'gear-box-legendary':1}],[530,0,{ticket:3}],[600,1500,{}],
] as const)('crosses exactly %s lights with the specified reward',(threshold,crystals,items)=>{
 const lit:Record<string,number>={}
 let remaining=threshold-1,date=18
 while(remaining>0){const count=Math.min(60,remaining);lit['2026-12-'+date]=count;remaining-=count;date++}
 const level=[30,70,120,180,250,320,390,460,530,600].indexOf(threshold)
 const state={version:1,data:{'2026':{lights:threshold-1,lit,level}}}
 const today={...feed('2026-12-31'),pushups:5}
 const out=lightTree(state,today.day,facts(today))!
 expect(out.delta).toBe(1)
 expect(out.crystals).toBe(crystals);expect(out.items).toEqual(items)
 expect(treeFor(out.state,today.day)?.level).toBe(level+1)
})
