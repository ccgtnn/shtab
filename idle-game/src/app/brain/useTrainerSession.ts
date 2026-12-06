import { computed,onMounted,onBeforeUnmount,ref } from 'vue'
import { gameDayKeyFallback } from '../../core'
import { systemClock } from '../../infra'
import { initialProgress,type PracticeRound } from '../../meta'
import { useGameStore } from '../store'
import type { GameIconId } from './game-icons'

type Phase='rules'|'countdown'|'preview'|'playing'|'count'|'result'|'interrupted'
type RoundResult={q:number;passedAntiAfk:boolean}
type RoundSettings={rank:number;difficulty:number}
type Timer={cancel:()=>void}

// Views own stimuli, input locks and phase-specific timings.
export function useTrainerSession(gameId:GameIconId,submit:()=>((round:PracticeRound)=>Promise<boolean>)|undefined,complete:(round:PracticeRound)=>void,active:readonly Phase[],reset:()=>void){
  const game=useGameStore()
  const progress=computed(()=>game.view.state?.brain[gameId]??initialProgress())
  const phase=ref<Phase>('rules')
  const before=ref(initialProgress()),after=ref(initialProgress()),saving=ref(false),saveError=ref(false)
  const timers=new Map<string,Timer>()
  let generation=0,started=0,day=''
  const now=()=>globalThis.performance.now()
  function clearTimer(slot:string){timers.get(slot)?.cancel();timers.delete(slot)}
  function clearTimers(){for(const slot of timers.keys())clearTimer(slot)}
  function timeout(slot:string,callback:()=>void,ms:number){
    clearTimer(slot)
    const handle=globalThis.setTimeout(()=>{timers.delete(slot);callback()},ms)
    timers.set(slot,{cancel:()=>globalThis.clearTimeout(handle)})
  }
  function interval(slot:string,callback:()=>void,ms:number){
    clearTimer(slot)
    const handle=globalThis.setInterval(callback,ms)
    timers.set(slot,{cancel:()=>globalThis.clearInterval(handle)})
  }
  function stop(){clearTimers();reset()}
  function interrupt(){
    if(!active.includes(phase.value))return
    generation++;stop();phase.value='interrupted'
  }
  function interruptIfHidden(){
    if(document.visibilityState!=='hidden')return false
    interrupt();return true
  }
  function visibility(){interruptIfHidden()}
  function begin(){
    const state=game.view.state
    if(!state||game.view.blocked||saving.value)return null
    stop();generation++;saveError.value=false
    before.value={...progress.value};after.value={...before.value}
    return state
  }
  function captureDay(){day=game.view.feed?.today.day??gameDayKeyFallback(systemClock.nowMs())}
  function startClock(at=now()){started=at}
  const elapsed=()=>Math.max(0,now()-started)
  const duration=(ms=elapsed())=>Math.max(1,Math.round(ms))
  async function finish(token:number,round:RoundSettings,out:RoundResult,ms=elapsed()){
    if(token!==generation||phase.value==='result')return
    phase.value='result';saving.value=true
    const practice:PracticeRound={rank:round.rank,difficulty:round.difficulty,q:out.q,passedAntiAfk:out.passedAntiAfk,durationMs:duration(ms),interrupted:false}
    complete(practice)
    const handler=submit()
    const saved=await (handler?handler(practice):game.dispatch({type:'RECORD_PRACTICE',day,game:gameId,round:practice}))
    if(token!==generation)return
    saveError.value=!saved;after.value={...progress.value};saving.value=false
  }
  onMounted(()=>document.addEventListener('visibilitychange',visibility))
  onBeforeUnmount(()=>{generation++;stop();document.removeEventListener('visibilitychange',visibility)})
  return {phase,progress,before,after,saving,saveError,begin,captureDay,finish,interruptIfHidden,now,startClock,elapsed,timeout,interval,clearTimer,clearTimers,get generation(){return generation}}
}
