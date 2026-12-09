import { next, type GameDay } from '../core'
import { qualityBand, staircase } from '../engines'
import { initialProgress, type SaveState, type BrainProgress } from './state'
import { sessionId, type GameSession } from './training'
export interface PracticeRound { rank?:number; difficulty:number; q:number; passedAntiAfk:boolean; durationMs:number; interrupted:boolean }
export function validPractice(game:string, round:PracticeRound) {
  return (game==='stroop'||game==='memory'||game==='hiddenrule'||game==='nback'||game==='tower'||game==='navigator') && (round.rank===undefined || (Number.isInteger(round.rank)&&round.rank>=1&&round.rank<=maxRank(game))) && Number.isInteger(round.difficulty)&&round.difficulty>=1&&round.difficulty<=100
    && Number.isFinite(round.q)&&round.q>=0&&round.q<=1&&typeof round.passedAntiAfk==='boolean'
    && Number.isInteger(round.durationMs)&&round.durationMs>0&&round.durationMs<=2147483647&&typeof round.interrupted==='boolean'
}
export const maxRank = (game:string) => game==='stroop'||game==='memory'||game==='hiddenrule'||game==='nback'||game==='tower'||game==='navigator'?5:1
export function advanceProgress(prior:BrainProgress,round:PracticeRound,cap:number):BrainProgress {
  if(round.interrupted || (round.rank??1)!==prior.rank)return prior
  const highStreak=prior.rank<cap && round.difficulty>=90 && round.q>=.9 ? prior.highStreak+1 : 0
  if(highStreak>=3)return {rank:prior.rank+1,difficulty:40,lastBand:null,highStreak:0}
  return {...prior,difficulty:staircase(prior.difficulty,round.q,prior),lastBand:qualityBand(round.q),highStreak}
}
// Reserve one independent RNG word per completed practice; replays consume it deterministically.
export function practiceSeed(state:SaveState):number {
  return Math.floor(next(state.rng.puzzles).value*4294967296)
}
export function recordPractice(state:SaveState, day:GameDay, game:string, round:PracticeRound):GameSession[] {
  if(round.interrupted)return []
  const prior=state.brain[game]??initialProgress()
  state.brain[game]=advanceProgress(prior,round,maxRank(game))
  state.rng.puzzles=next(state.rng.puzzles).nextState
  return [{id:sessionId(state),day,game,...(round.rank===undefined?{}:{rank:round.rank}),difficulty:round.difficulty,q:round.q,duration_ms:round.durationMs}]
}
