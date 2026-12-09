import { dayOrdinal, type GameDay } from '../core'
import { initialProgress, type SaveState } from './state'
import { availableGames } from './training-types'

export interface ProfileDay { day:GameDay; game:string; sessions:number; best_level:number; avg_q:number }
export interface ProfileTotal { game:string; total_sessions:number; recent_avg_q:number }
export interface ProfileHistory { today:GameDay; days:ProfileDay[]; totals:ProfileTotal[]; active_days:GameDay[] }
export function gameLevel(rank:number,difficulty:number) { return (rank-1)*100+difficulty }
export function gameLevels(state:SaveState) {
  return availableGames.map(game=>{
    const {rank,difficulty}=state.brain[game]??initialProgress()
    return {game,rank,difficulty,level:gameLevel(rank,difficulty)}
  })
}
const indexOf=(levels:readonly number[])=>Math.max(1,Math.round(levels.reduce((sum,l)=>sum+l,0)/(levels.length*5)))
export function cognitiveIndex(state:SaveState) { return indexOf(gameLevels(state).map(g=>g.level)) }
// A comparable historical index requires a measured level for all available games on that day.
export function weeklyChange(state:SaveState,days:readonly ProfileDay[],today:GameDay):number|null {
  const target=dayOrdinal(today)-7
  const levels=availableGames.map(game=>days.find(d=>d.game===game&&dayOrdinal(d.day)===target)?.best_level)
  if(levels.some(l=>l===undefined))return null
  return cognitiveIndex(state)-indexOf(levels.map(l=>l!))
}
export function trainingStreak(days:readonly GameDay[],today:GameDay) {
  const active=new Set(days.map(dayOrdinal).filter(Number.isFinite))
  let day=dayOrdinal(today)
  if(!active.has(day))day--
  let count=0
  while(active.has(day)){count++;day--}
  return count
}
export interface SparkPoint { x:number; y:number }
export function sparkline(days:readonly ProfileDay[],game:string,today:GameDay,span=30):SparkPoint[][] {
  const last=dayOrdinal(today),first=last-span+1
  const values=new Map(days.filter(d=>d.game===game).map(d=>[dayOrdinal(d.day),d.best_level]))
  const segments:SparkPoint[][]=[]
  let segment:SparkPoint[]=[]
  for(let i=0;i<span;i++){
    const level=values.get(first+i)
    if(level===undefined){if(segment.length)segments.push(segment);segment=[];continue}
    segment.push({x:4+112*i/Math.max(1,span-1),y:36-32*(level-1)/499})
  }
  if(segment.length)segments.push(segment)
  return segments
}
