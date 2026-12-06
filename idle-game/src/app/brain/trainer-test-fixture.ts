import { createPinia } from 'pinia'
import { vi } from 'vitest'
import { createInitialState,type PracticeRound } from '../../meta'
import { useGameStore } from '../store'
import type { GameIconId } from './game-icons'
export function trainerFixture(gameId:GameIconId,rank=1,difficulty=10){
  vi.useFakeTimers()
  const pinia=createPinia(),game=useGameStore(pinia)
  const state=createInitialState(42,0)
  state.brain[gameId]={rank,difficulty,lastBand:null,highStreak:0}
  game.view={...game.view,state}
  const submitRound=vi.fn(async (_round:PracticeRound)=>{void _round;return true})
  return {pinia,state,submitRound}
}
