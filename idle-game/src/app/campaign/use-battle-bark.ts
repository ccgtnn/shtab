import { inject,onBeforeUnmount,ref,type InjectionKey } from 'vue'
import { createBattleBarkSession,type BattleBark,type BattleBarkPicker } from '../../meta'
export const battleBarkSessionKey:InjectionKey<BattleBarkPicker>=Symbol('battle-bark-session')
/** Cosmetic wall-clock lifetime, independent of battle playback/speed and persisted state. */
export function useBattleBark(input:()=>Parameters<BattleBarkPicker>|null){
 const battleBark=inject(battleBarkSessionKey,createBattleBarkSession,true)
 const bark=ref<BattleBark|null>(null)
 let timer:ReturnType<typeof globalThis.setTimeout>|undefined
 function dismissBark(){globalThis.clearTimeout(timer);timer=undefined;bark.value=null}
 function showBark(){
  dismissBark()
  const args=input()
  if(args)bark.value=battleBark(...args)
  if(bark.value)timer=globalThis.setTimeout(dismissBark,3000)
 }
 onBeforeUnmount(dismissBark)
 return {bark,dismissBark,showBark}
}
