import { next, type GameDay } from '../core'
import { qualityBand, staircase } from '../engines'
import type { SaveState } from './state'
import { sessionId, type GameSession } from './training'
export interface PracticeRound { difficulty:number; q:number; passedAntiAfk:boolean; durationMs:number; interrupted:boolean }
export function validPractice(game:string, round:PracticeRound) {
  return game==='stroop' && Number.isInteger(round.difficulty)&&round.difficulty>=1&&round.difficulty<=100
    && Number.isFinite(round.q)&&round.q>=0&&round.q<=1&&typeof round.passedAntiAfk==='boolean'
    && Number.isInteger(round.durationMs)&&round.durationMs>0&&round.durationMs<=2147483647&&typeof round.interrupted==='boolean'
}
// Reserve one independent RNG word per completed practice; replays consume it deterministically.
export function practiceSeed(state:SaveState):number {
  return Math.floor(next(state.rng.puzzles).value*4294967296)
}
export function recordPractice(state:SaveState, day:GameDay, game:string, round:PracticeRound):GameSession[] {
  if(round.interrupted)return []
  const prior=state.brain[game]??{difficulty:10,lastBand:null}
  state.brain[game]={difficulty:staircase(prior.difficulty,round.q,prior),lastBand:qualityBand(round.q)}
  state.rng.puzzles=next(state.rng.puzzles).nextState
  return [{id:sessionId(state),day,game,difficulty:round.difficulty,q:round.q,duration_ms:round.durationMs}]
}
