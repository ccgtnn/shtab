import { expect,it } from 'vitest'
import { initialEvents,treeAvailable,treeDayFacts } from './events'
import type { FeedDay } from './state'
const feed:FeedDay={day:'2026-12-18',sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
it('adapts core conditions without awarding invalid feed or falling through a duplicate day',()=>{
 expect(treeDayFacts(feed)).toEqual({day:feed.day,bedtime:true,idealSleep:true,barbell:false,mainTask:false,habitsRatio:0,pushups:0,squats:0})
 const invalid={...feed,habits_points_done:1}
 expect(treeDayFacts(invalid)).toBeNull()
 const facts={serverDay:feed.day,today:invalid,yesterday:feed}
 expect(treeAvailable(initialEvents(),feed.day,facts)).toBeNull()
 expect(treeAvailable(initialEvents(),feed.day,{...facts,today:feed,yesterday:invalid})?.total).toBe(15)
})
