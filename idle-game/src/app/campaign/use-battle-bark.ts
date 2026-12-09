import { onBeforeUnmount,ref } from 'vue'
import { battleBark,type BattleBark } from '../../meta'
/** Cosmetic wall-clock lifetime, independent of battle playback/speed and persisted state. */
export function useBattleBark(input:()=>Parameters<typeof battleBark>|null){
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
