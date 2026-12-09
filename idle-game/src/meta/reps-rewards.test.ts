import { expect, it } from 'vitest'
import { applyCommand, createInitialState, economyConfig, type FeedDay, type SaveState, type Claimed } from './index'
const day = '2026-12-09'
const blank = (date = day): FeedDay => ({day:date,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0})
function claim(state: SaveState, pushups?: number, squats?: number, date = day, claimed: Claimed[] = []) {
  const result = applyCommand(state,{type:'CLAIM_SHTAB_DAY',day:date,serverToday:day,feedDay:{...blank(date),pushups,squats},claimed},0)
  if (!result.ok) throw Error(result.error)
  return result.value
}
it('pays the difference, retains paid repeats after a correction and caps each exercise at 200', () => {
  let state = createInitialState(1,0)
  for (const [count, expected] of [[20,20],[20,0],[35,15],[10,0],[25,0],[36,1],[200,164],[250,0]]) {
    const out = claim(state,count)
    expect(out.reward.crystals).toBe(expected)
    expect(out.reward.credits).toBe(0)
    expect(out.state.chest.points).toBe(0)
    state = out.state
  }
  const next = claim(state,250,250,'2026-12-08')
  expect(next.reward.crystals).toBe(400)
  expect(next.claims.map(c => c.key)).toEqual(['pushups:2026-12-08','squats:2026-12-08'])
  expect(claim(next.state,250,250,'2026-12-08').reward.crystals).toBe(0)
})
it('preserves every repetition from 1 to 200 through ratio storage and server claims', () => {
  let state = createInitialState(1,0)
  for (let n = 1; n <= 200; n++) {
    const out = claim(state,n,n)
    expect(out.reward.crystals).toBe(2)
    expect(Math.round(out.claims[0]!.ratio! * 200)).toBe(n)
    expect(claim(createInitialState(1,0),n,n,day,out.claims).reward.crystals).toBe(0)
    state = out.state
  }
  expect(state.balances.crystals).toBe(400)
  expect(economyConfig.reps).toEqual({crystalsPerRep:1,dailyLimit:200})
})
it('does not reward an older server without repetition fields or multiply rewards by season or streak', () => {
  const state = createInitialState(1,0)
  expect(claim(state).reward.crystals).toBe(0)
  state.streaks.barbell = ['2026-12-07','2026-12-08']
  expect(claim(state,20,15).reward.crystals).toBe(35)
})
