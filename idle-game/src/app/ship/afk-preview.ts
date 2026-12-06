import { afkRate,applyCommand,cloneState,currenciesA,economyConfig,observeClock,settleAfk,storageHours,zeroAmounts,type SaveState } from '../../meta'
export function afkPreview(state:SaveState,nowMs:number){
  // Preview on an independent draft with the same settlement/rollback rules as COLLECT_AFK.
  const draft=cloneState(state)
  observeClock(draft,nowMs,economyConfig)
  settleAfk(draft,nowMs,economyConfig)
  const cap=storageHours(state,economyConfig)*afkRate(state,economyConfig)/24
  const collected=applyCommand(state,{type:'COLLECT_AFK'},nowMs)
  const reward=zeroAmounts()
  if(collected.ok)for(const currency of currenciesA)reward[currency]=collected.value.state.balances[currency]-state.balances[currency]
  return {hours:draft.afkBank,cap,percent:cap>0?Math.min(100,draft.afkBank/cap*100):0,reward}
}
