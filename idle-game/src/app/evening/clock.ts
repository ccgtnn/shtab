import { computed,inject,type ComputedRef,type InjectionKey } from 'vue'
import type { GameDay } from '../../core'
import { eveningPhase } from '../../meta'
export const gameClockKey:InjectionKey<ComputedRef<{correctedNowMs:number;day:GameDay}>>=Symbol('game-clock')
export function useEveningClock(){
 const clock=inject(gameClockKey,computed(()=>({correctedNowMs:0,day:'1970-01-01'})))
 return {clock,phase:computed(()=>eveningPhase(clock.value.correctedNowMs))}
}
