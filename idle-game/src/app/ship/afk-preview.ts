import type { GameDay } from '../../core'
import { seasonGameDay,afkRate,storedAfkHours,applyCommand,cloneState,currenciesA,economyConfig,observeClock,settleAfk,storageHours,zeroAmounts,type SaveState } from '../../meta'
export function afkPreview(state:SaveState,nowMs:number,day?:GameDay){
  // Preview on an independent draft with the same settlement/rollback rules as COLLECT_AFK.
  const logicalDay=day??seasonGameDay(nowMs)
  const draft=cloneState(state)
  observeClock(draft,nowMs,economyConfig)
  settleAfk(draft,nowMs,economyConfig,logicalDay)
  const cap=storageHours(state,economyConfig)*afkRate(state,economyConfig,logicalDay)/24
  const collected=applyCommand(state,{type:'COLLECT_AFK'},nowMs,undefined,logicalDay)
  const reward=zeroAmounts()
  if(collected.ok)for(const currency of currenciesA)reward[currency]=collected.value.state.balances[currency]-state.balances[currency]
  return {hours:draft.afkBank,cap,percent:cap>0?Math.min(100,storedAfkHours(draft,economyConfig)/storageHours(state,economyConfig)*100):0,reward}
}
