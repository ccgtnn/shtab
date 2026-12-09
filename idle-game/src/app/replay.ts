import { gameDayKeyFallback } from '../core'
import { applyCommand,dailyGames,isSafeCommand,safeFeedSnapshot,sameSafe, type SaveState, type Command, type Claim, type Claimed, type GameSession, type WireSaveState } from '../meta'
import type { CacheRecord, GameFeed, Pending } from '../infra'
export type GameRecord = CacheRecord<SaveState,Command,WireSaveState>
export function mergeClaims(base: Claimed[], added: Claim[]): Claimed[] {
  const result = new Map(base.map(c => [c.key,c]))
  for (const c of added) result.set(c.key,{key:c.key,ratio:c.ratio ?? null})
  return [...result.values()]
}
export function replay(record: GameRecord, feed: GameFeed | null, count = record.pendingCommands.length) {
  let state = record.snapshot.state ?? record.initial
  let known = record.snapshot.claims
  const claims: Claim[] = [], sessions: GameSession[] = [], kept: Pending<Command>[] = []
  let dropped = 0
  for (const pending of record.pendingCommands.slice(0,count)) {
    let command = pending.command
    if(isSafeCommand(command)&&feed)command={...command,feed:safeFeedSnapshot(feed)}
    if (command.type === 'CLAIM_SHTAB_DAY') {
      const day = command.day
      const fresh = feed ? [feed.today,feed.yesterday].find(d => d.day === day) : command.feedDay
      if (!fresh) { dropped++; continue }
      command = {...command,feedDay:fresh,serverToday:feed?.today.day ?? command.serverToday,claimed:mergeClaims(known,[])}
    }
    if(command.type==='START_TRAINING'&&!command.games)command={...command,games:dailyGames(command.day,['stroop','memory','nback'])}
    if(command.type==='TRAINING_ROUND')command={...command,serverToday:feed?.today.day??command.serverToday,claimed:mergeClaims(known,[])}
    // Preserve the bonus day of every queued action. Fresh server day still
    // controls claim validation and other existing economy rules.
    const originalDay=pending.currentDay??(pending.command.type==='TRAINING_ROUND'?pending.command.serverToday:undefined)??gameDayKeyFallback(pending.nowMs)
    const currentDay=feed?.today.day??pending.currentDay
    const result = applyCommand(state,command,pending.nowMs,undefined,currentDay,false,originalDay,feed?{serverDay:feed.today.day,today:{...feed.today},yesterday:{...feed.yesterday}}:undefined)
    if (!result.ok) { dropped++; continue }
    if ((command.type === 'RECORD_PRACTICE'||command.type==='TRAINING_ROUND') && command.round.interrupted) continue
    // A claim already fully acknowledged by the server needs no second commit.
    if (command.type === 'CLAIM_SHTAB_DAY' && !result.value.claims.length) continue
    if(command.type==='safe-settle'&&sameSafe(state.safe,result.value.state.safe))continue
    state = result.value.state
    claims.push(...result.value.claims); sessions.push(...result.value.sessions)
    known = mergeClaims(known,result.value.claims)
    kept.push({...pending,command,currentDay:originalDay})
  }
  return {state,claims,sessions,kept,dropped}
}
