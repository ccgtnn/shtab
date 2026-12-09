import { effectScope,nextTick,reactive } from 'vue'
import { expect,it,vi } from 'vitest'
import { applyCommand,createInitialState,initialSafe,type Command } from '../meta'
import { replay } from './replay'
import { useSafeSettle } from './use-safe-settle'
import type { GameStore } from './use-screen-navigation'
const night=(day:string,good=false)=>({day,sleep_logged:good,bed_before_target:good,wake_before_target:good})
const feed={server_now_ms:0,today:night('2026-12-08'),yesterday:night('2026-12-07')}
it('settles only new work, accepts a late good today, and stops after disposal',async()=>{
 const state=createInitialState(1,0),dispatch=vi.fn(async(c:Command)=>{
  const r=applyCommand(game.view.state,{...c,feed:game.view.feed} as Command,0)
  if(r.ok)game.view.state=r.value.state
  return r.ok
 })
 const game=reactive({auth:'signed-in',view:{state,feed,busy:false,blocked:false},dispatch})
 const scope=effectScope();scope.run(()=>useSafeSettle(game as unknown as GameStore));await nextTick();await nextTick()
 expect(dispatch).toHaveBeenCalledOnce()
 game.view.feed={...feed};await nextTick();expect(dispatch).toHaveBeenCalledOnce()
 game.view.feed={...feed,today:night('2026-12-08',true)};await nextTick();await nextTick()
 expect(dispatch).toHaveBeenCalledTimes(2);expect(game.view.state.safe.rate).toBe(5)
 scope.stop();game.view.feed={...feed,today:night('2026-12-09',true)};await nextTick();expect(dispatch).toHaveBeenCalledTimes(2)
})
it('does not retry refused identical work in a loop or send without feed',async()=>{
 const dispatch=vi.fn(async()=>false),game=reactive({auth:'signed-in',view:{state:createInitialState(1,0),feed:null as typeof feed|null,busy:false,blocked:false},dispatch})
 const scope=effectScope();scope.run(()=>useSafeSettle(game as unknown as GameStore));await nextTick();expect(dispatch).not.toHaveBeenCalled()
 game.view.feed=feed;await nextTick();await nextTick();expect(dispatch).toHaveBeenCalledOnce()
 game.view.feed={...feed};await nextTick();expect(dispatch).toHaveBeenCalledOnce();scope.stop()
})
it('replays safe actions against the fresh server feed, never the queued phone date, and omits empty settles',()=>{
 const state=createInitialState(1,0);state.safe={...initialSafe(),principal:3000,lastDay:'2026-12-01',weekStart:'2026-12-01',lastNight:'2026-12-01'}
 const command={type:'safe-settle' as const,feed:{today:night('2026-12-02'),yesterday:night('2026-12-01')}}
 const record={snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[{command,nowMs:0}],attempt:null}
 const out=replay(record,{...feed,today:night('2026-12-11'),yesterday:night('2026-12-10')} as Parameters<typeof replay>[1])
 expect(out.state.safe.lastDay).toBe('2026-12-11');expect(out.state.safe.ready).toBe(120);expect(out.state.safe.accrued).toBe(36_000)
 const again=replay({...record,snapshot:{...record.snapshot,state:out.state},pendingCommands:out.kept},null)
 expect(again.kept).toEqual([])
})
