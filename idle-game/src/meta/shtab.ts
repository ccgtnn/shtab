import type { SaveState, Claim, Claimed, FeedDay, LegacyFeedDay, StreakKind } from './state'
import { zeroAmounts, type EconomyConfig } from './economy/config'
import { allReward, bagReward, mergeReward, addHours, drawSlot } from './economy/rewards'
import { streakMultiplier } from './streaks'

export function validFeed(day: FeedDay | LegacyFeedDay): day is FeedDay {
  if (!('habits_points_done' in day) || !('habits_points_total' in day)) return false
  return Number.isSafeInteger(day.habits_done) && Number.isSafeInteger(day.habits_total)
    && day.habits_done >= 0 && day.habits_done <= day.habits_total
    && Number.isSafeInteger(day.habits_points_done) && Number.isSafeInteger(day.habits_points_total)
    && day.habits_points_done >= 0 && day.habits_points_done <= day.habits_points_total
    && [day.sleep_logged, day.bed_before_target, day.workout_done, day.workout_is_pr, day.main_task_done].every(v => typeof v === 'boolean')
}
export function shtabReward(state: SaveState, feed: FeedDay, claimed: Claimed[], config: EconomyConfig) {
  const day = feed.day, reward = zeroAmounts(), claims: Claim[] = []
  const previous = (prefix: string) => {
    const key = prefix + ':' + day
    return Math.max(state.localClaims[key] ?? 0, ...claimed.filter(c => c.key === key).map(c => c.ratio ?? 1))
  }
  const claim = (prefix: string, ratio?: number) => {
    const key = prefix + ':' + day
    state.localClaims[key] = ratio ?? 1
    claims.push(ratio === undefined ? { key, day } : { key, day, ratio })
  }
  const b = config.barbell, w = config.wellbeing
  // Seed barbell series from already granted claims if present; never pay those again.
  if (feed.workout_done) {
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
  for (const [prefix, active] of [['sleep', feed.sleep_logged], ['bedtime', feed.bed_before_target]] as const) {
    if (!active) continue
    const multiplier = streakMultiplier(state, prefix, day, w.streakRate, w.streakCap, 0)
    if (previous(prefix)) continue
    mergeReward(reward, bagReward(state, shareHours * multiplier, 1, config))
    reward.crystals += shareCrystals * multiplier
    claim(prefix)
  }
  if (feed.habits_points_total > 0) {
    const ratio = Number(BigInt(feed.habits_points_done) * 10000n / BigInt(feed.habits_points_total)) / 10000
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
  if (feed.main_task_done && !previous('main-task')) {
    mergeReward(reward, allReward(state, config.mainTask.hours, config))
    reward.crystals += config.mainTask.crystals
    claim('main-task')
  }
  return { reward, claims }
}
