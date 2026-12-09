import type { FeedDay } from './state'
export function feedRewardFacts(feed:FeedDay) {
 return {
  bedtime:feed.sleep_logged&&feed.bed_before_target,
  idealSleep:feed.sleep_logged&&feed.bed_before_target&&feed.wake_before_target===true,
  wake:feed.sleep_logged&&feed.wake_before_target===true,
  mainTask:feed.main_task_done,
  barbell:feed.workout_done,
  habitsRatio:feed.habits_points_total>0?Number(BigInt(feed.habits_points_done)*10000n/BigInt(feed.habits_points_total))/10000:0,
 }
}
