import { onScopeDispose,watch } from 'vue'
import { safeNeedsSettle,safeFeedSnapshot } from '../meta'
import type { GameStore } from './use-screen-navigation'
export function useSafeSettle(game:GameStore){
 let working=false,lastAttempt='',disposed=false
 async function settle(){
  const {feed,state,busy,blocked}=game.view
  if(disposed||working||game.auth!=='signed-in'||!feed||!state||busy||blocked)return
  if(!safeNeedsSettle(state.safe,feed)){lastAttempt='';return}
  const key=JSON.stringify([game.storyOwner,state.safe,safeFeedSnapshot(feed)])
  if(key===lastAttempt)return
  lastAttempt=key;working=true
  try{await game.dispatch({type:'safe-settle'})}catch{/* The store reports save failures; retry only after inputs change. */}finally{working=false;if(!disposed)void settle()}
 }
 watch(()=>[game.auth,game.storyOwner,game.view.feed,game.view.state?.safe,game.view.busy,game.view.blocked] as const,settle,{immediate:true})
 onScopeDispose(()=>{disposed=true})
}
