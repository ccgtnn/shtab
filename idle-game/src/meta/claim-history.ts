import { dayOrdinal,type GameDay } from '../core'
import type { SaveState } from './state'
const RETENTION_DAYS=7
// Claims use prefix:day; zone counters use day:zone.
export function pruneClaimHistory(state:SaveState,today:GameDay){
  const cutoff=dayOrdinal(today)-RETENTION_DAYS
  for(const key of Object.keys(state.localClaims)){
    if(dayOrdinal(key.slice(-10))<cutoff)delete state.localClaims[key]
  }
  for(const key of Object.keys(state.zoneCounts)){
    if(dayOrdinal(key.slice(0,10))<cutoff)delete state.zoneCounts[key]
  }
}
