import { dayOrdinal,dayFromOrdinal } from '../../core'
import type { GameFeed } from '../../infra'
import { seasonGameDay } from '../../meta'
export function trainingClock(localMs:number,offsetMs:number,feed:GameFeed|null,overrideDay?:string){
  const correctedNowMs=Math.max(0,Math.round(localMs+offsetMs))
  // Retain the server's logical-day convention, extrapolate across the offline EKB boundary.
  const day=feed?dayFromOrdinal(dayOrdinal(feed.today.day)+dayOrdinal(seasonGameDay(correctedNowMs))-dayOrdinal(seasonGameDay(feed.server_now_ms))):seasonGameDay(correctedNowMs)
  return {correctedNowMs,day:overrideDay??day}
}
