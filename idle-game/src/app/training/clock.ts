import { gameDayKeyFallback,dayOrdinal,dayFromOrdinal } from '../../core'
import type { GameFeed } from '../../infra'
export function trainingClock(localMs:number,offsetMs:number,feed:GameFeed|null){
  const correctedNowMs=Math.max(0,Math.round(localMs+offsetMs))
  // Retain the server's logical-day convention, extrapolate across the offline EKB boundary.
  const day=feed?dayFromOrdinal(dayOrdinal(feed.today.day)+dayOrdinal(gameDayKeyFallback(correctedNowMs))-dayOrdinal(gameDayKeyFallback(feed.server_now_ms))):gameDayKeyFallback(correctedNowMs)
  return {correctedNowMs,day}
}
