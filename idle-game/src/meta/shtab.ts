import { feedRewardFacts } from './feed-rewards'
import { dayOrdinal,dayFromOrdinal,type GameDay } from '../core'
import type { RewardPart } from './reward-log'
import { activeSeason } from './events'
import type { SaveState, Claim, Claimed, FeedDay, LegacyFeedDay, StreakKind, ChestKind } from './state'
import { zeroAmounts, type EconomyConfig } from './economy/config'
import { allReward, bagReward, mergeReward, addHours, drawSlot } from './economy/rewards'
import { streakMultiplier } from './streaks'

export function validFeed(day: FeedDay | LegacyFeedDay): day is FeedDay {
  if (!('habits_points_done' in day) || !('habits_points_total' in day)) return false
  return (day.task_weight_done===undefined||(Number.isSafeInteger(day.task_weight_done)&&day.task_weight_done>=0))
    && (day.pushups===undefined||(Number.isSafeInteger(day.pushups)&&day.pushups>=0))
    && (day.squats===undefined||(Number.isSafeInteger(day.squats)&&day.squats>=0))
    && (day.wake_before_target===undefined||typeof day.wake_before_target==='boolean')
    && (day.sleep_week===undefined||(Number.isSafeInteger(day.sleep_week)&&day.sleep_week>=0&&day.sleep_week<=7))
    && (day.sleep_streak===undefined||(Number.isSafeInteger(day.sleep_streak)&&day.sleep_streak>=0))
    && Number.isSafeInteger(day.habits_done) && Number.isSafeInteger(day.habits_total)
    && day.habits_done >= 0 && day.habits_done <= day.habits_total
    && Number.isSafeInteger(day.habits_points_done) && Number.isSafeInteger(day.habits_points_total)
    && day.habits_points_done >= 0 && day.habits_points_done <= day.habits_points_total
    && [day.sleep_logged, day.bed_before_target, day.workout_done, day.workout_is_pr, day.main_task_done].every(v => typeof v === 'boolean')
}
export function sleepStreakReward(streak:number,config:EconomyConfig):number {
  const {short,long}=config.sleepStreak
  return streak>0&&streak%long.every===0?long.crystals:streak>0&&streak%short.every===0?short.crystals:0
}
export function shtabReward(state: SaveState, feed: FeedDay, claimed: Claimed[], config: EconomyConfig) {
  const facts=feedRewardFacts(feed)
  const day = feed.day, reward = zeroAmounts(), claims: Claim[] = [], parts:RewardPart[]=[]
  let checkpoint=zeroAmounts()
  const previous = (prefix: string) => {
    const key = prefix + ':' + day
    return Math.max(state.localClaims[key] ?? 0, ...claimed.filter(c => c.key === key).map(c => c.ratio ?? 1))
  }
  const claim = (prefix: string, ratio?: number) => {
    const amounts=zeroAmounts()
    for(const currency of ['credits','heroXp','essence','crystals'] as const)amounts[currency]=Math.max(0,reward[currency]-checkpoint[currency])
    checkpoint={...reward}
    parts.push({source:prefix.startsWith('sleep-week-')?'sleep-week':prefix==='chest-ideal-sleep'?'ideal-sleep':prefix,amounts,factDay:day})
    const key = prefix + ':' + day
    state.localClaims[key] = ratio ?? 1
    claims.push(ratio === undefined ? { key, day } : { key, day, ratio })
  }
  const weight=Math.min(feed.task_weight_done??0,config.tasks.dailyWeightCap)
  const paidWeight=Math.round(previous('tasks-weight')*config.tasks.dailyWeightCap)
  if(weight>paidWeight){
    reward.crystals+=(weight-paidWeight)*config.tasks.crystalsPerWeight
    claim('tasks-weight',weight/config.tasks.dailyWeightCap)
  }
  for (const kind of ['pushups', 'squats'] as const) {
    const count = Math.min(feed[kind] ?? 0, config.reps.dailyLimit)
    const paid = Math.round(previous(kind) * config.reps.dailyLimit)
    if (count > paid) {
      reward.crystals += (count - paid) * config.reps.crystalsPerRep
      claim(kind, count / config.reps.dailyLimit)
    }
  }
  const b = config.barbell, w = config.wellbeing
  // Seed barbell series from already granted claims if present; never pay those again.
  if (facts.barbell) {
    const multiplier = streakMultiplier(state, 'barbell', day, b.streakRate, b.streakCap, b.maxGapDays)
    if (!previous('barbell')) {
      mergeReward(reward, bagReward(state, b.hours * multiplier, b.slots, config))
      reward.crystals += b.crystals * multiplier
      claim('barbell')
    }
    if (feed.workout_is_pr && !previous('barbell-pr')) {
      mergeReward(reward, bagReward(state, b.prHours * multiplier, b.prSlots, config))
      reward.crystals += b.prCrystals * multiplier
      claim('barbell-pr')
    }
  }
  const shares = feed.habits_points_total ? 3 : 2
  const shareHours = w.hours / shares, shareCrystals = w.crystals / shares
  // Keep legacy 'sleep' claim/streak keys for wake rewards so paid days cannot be paid again.
  for (const [prefix, active] of [['sleep', facts.wake], ['bedtime', facts.bedtime]] as const) {
    if (!active) continue
    const multiplier = streakMultiplier(state, prefix, day, w.streakRate, w.streakCap, 0)
    if (previous(prefix)) continue
    mergeReward(reward, bagReward(state, shareHours * multiplier, 1, config))
    reward.crystals += shareCrystals * multiplier
    claim(prefix)
  }
  if (feed.habits_points_total > 0) {
    const ratio = facts.habitsRatio
    const old = previous('habits')
    if (ratio > old) {
      // Positive participation counts for the streak; lock the first multiplier and slot for all later top-ups.
      const kind: StreakKind = 'habits'
      const multiplier = state.habitMultipliers[day] ?? streakMultiplier(state, kind, day, w.streakRate, w.streakCap, 0)
      const slot = state.habitSlots[day] ?? drawSlot(state, config)
      state.habitSlots[day] = slot; state.habitMultipliers[day] = multiplier
      addHours(reward, state, slot, shareHours * (ratio - old) * multiplier * config.bagValueScale, config)
      reward.crystals += shareCrystals * (ratio - old) * multiplier
      claim('habits', ratio)
    }
  }
  if (facts.mainTask && !previous('main-task')) {
    mergeReward(reward, allReward(state, config.mainTask.hours, config))
    reward.crystals += config.mainTask.crystals
    claim('main-task')
  }
  const ideal=facts.idealSleep
  if(ideal)for(const bonus of config.sleepWeek){
    const prefix='sleep-week-'+bonus.nights
    if((feed.sleep_week??0)<bonus.nights||sleepWeekClaimed(state.localClaims,claimed,day,prefix))continue
    reward.crystals+=bonus.crystals
    claim(prefix)
  }
  const kinds:readonly [ChestKind,boolean][]=[['barbell',facts.barbell],['ideal_sleep',ideal],['main_task',facts.mainTask]]
  for(const [kind,active] of kinds){
    const key='chest-'+kind.replaceAll('_','-')
    if(!active||previous(key)||(state.chest.log[day]??[]).includes(kind))continue
    const points=config.chest.points[kind]*(kind==='ideal_sleep'?activeSeason(day,config).sleepChestMultiplier:1)
    if(!Number.isSafeInteger(state.chest.points+points))continue
    state.chest.points+=points
    const log=state.chest.log[day]??=[]
    log.push(kind)
    if(kind==='ideal_sleep')reward.crystals+=config.idealSleep.crystals
    claim(key)
  }
  return { reward, claims, parts }
}

export function sleepWeekStart(day:GameDay){const n=dayOrdinal(day);return dayFromOrdinal(n-((n+3)%7+7)%7)}
export function sleepWeekClaimed(local:SaveState['localClaims'],claimed:Claimed[],day:GameDay,prefix:string){
 const start=sleepWeekStart(day),end=dayFromOrdinal(dayOrdinal(start)+6)
 const matches=(key:string)=>key.startsWith(prefix+':')&&key.slice(prefix.length+1)>=start&&key.slice(prefix.length+1)<=end
 return Object.keys(local).some(key=>local[key]!>0&&matches(key))||claimed.some(c=>matches(c.key))
}
