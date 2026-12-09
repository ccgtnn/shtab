import { expect,it } from 'vitest'
import { availableGames,createInitialState,cognitiveIndex,gameLevel,weeklyChange,trainingStreak,sparkline,type ProfileDay } from './index'
const state=createInitialState(42,0),today='2026-12-06'
const row=(day:string,game:string,best_level:number):ProfileDay=>({day,game,best_level,sessions:1,avg_q:.8})
it('maps rank and difficulty to level and all available games to a rounded index',()=>{
  expect(gameLevel(1,1)).toBe(1);expect(gameLevel(3,42)).toBe(242);expect(gameLevel(5,100)).toBe(500)
  expect(cognitiveIndex(state)).toBe(2)
  const high=createInitialState(42,0)
  for(const game of availableGames)high.brain[game]={rank:5,difficulty:100,lastBand:null,highStreak:0}
  expect(cognitiveIndex(high)).toBe(100)
})
it('compares current index with a complete snapshot exactly seven days earlier',()=>{
  const rows=availableGames.map(g=>row('2026-11-29',g,5))
  expect(weeklyChange(state,rows,today)).toBe(1)
  expect(weeklyChange(state,rows.slice(1),today)).toBeNull()
  expect(weeklyChange(state,[],today)).toBeNull()
})
it('counts consecutive calendar days ending today or yesterday',()=>{
  expect(trainingStreak(['2026-12-03','2026-12-05','2026-12-04'],today)).toBe(3)
  expect(trainingStreak(['2026-12-06','2026-12-05','2026-12-03'],today)).toBe(2)
  expect(trainingStreak(['2026-12-04'],today)).toBe(0)
})
it('preserves the time axis and splits at missing days',()=>{
  const segments=sparkline([row('2026-12-02','stroop',1),row('2026-12-03','stroop',500),row(today,'stroop',250)],'stroop',today,5)
  expect(segments.map(s=>s.length)).toEqual([2,1])
  expect(segments[0]?.[0]).toEqual({x:4,y:36})
  expect(segments[0]?.[1]?.y).toBe(4)
  expect(segments[1]?.[0]?.x).toBe(116)
})
