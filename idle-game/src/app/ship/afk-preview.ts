import { afkRate,cloneState,economyConfig,observeClock,settleAfk,storageHours,type SaveState } from '../../meta'
export function afkPreview(state:SaveState,nowMs:number){
  // Preview on an independent draft with the same settlement/rollback rules as COLLECT_AFK.
  const draft=cloneState(state)
  observeClock(draft,nowMs,economyConfig)
  settleAfk(draft,nowMs,economyConfig)
  const cap=storageHours(state,economyConfig)*afkRate(state,economyConfig)/24
  return {hours:draft.afkBank,cap,percent:cap>0?Math.min(100,draft.afkBank/cap*100):0}
}
