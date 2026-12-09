import type { GameDay } from '../core'
import type { Amounts } from './economy/config'
import type { PracticeRound } from './practice'
export const trainingZones=['morning','day','evening'] as const
export type TrainingZone=typeof trainingZones[number]
export type TrainingSlot=TrainingZone|'free'
export const availableGames=['stroop','memory','hiddenrule','nback','tower','navigator'] as const
export const dailyTrainingGames=['stroop','memory','hiddenrule','navigator','tower'] as const
export interface TrainingRound extends Omit<PracticeRound,'interrupted'> { game:string }
export interface ActiveTraining {
  id:string; day:GameDay; zone:TrainingSlot; attempt:number; games:string[]; rounds:TrainingRound[]
  reward:Amounts|null
  neurosyncImproved?:boolean
}
export interface TrainingStart { type:'START_TRAINING'; id:string; day:GameDay; correctedNowMs:number; attempt:number; games?:string[] }
export interface TrainingRecord { type:'TRAINING_ROUND'; id:string; index:number; game:string; round:PracticeRound; serverToday?:GameDay; claimed?:{key:string;ratio?:number|null}[] }
