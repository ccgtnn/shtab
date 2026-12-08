import { expect,it } from 'vitest'
import { dayFromOrdinal,dayOrdinal } from '../core'
import { applyCommand,createInitialState,economyConfig,safeCapacity,safeUpgradeCost,initialSafe,migrateEnvelope,safeNeedsSettle,type SafeFeed,type SafeCommand,type SaveState } from './index'
const start='2026-12-01',date=(n:number)=>dayFromOrdinal(dayOrdinal(start)+n)
const night=(day:string,good=false)=>({day,sleep_logged:good,bed_before_target:good,wake_before_target:good})
const feed=(n:number,good=false,yesterdayGood=false):SafeFeed=>({today:night(date(n),good),yesterday:night(date(n-1),yesterdayGood)})
function run(s:SaveState,c:SafeCommand,n=0){const r=applyCommand(s,{...c,feed:c.feed??feed(n)},0);if(!r.ok)throw Error(r.error);return r.value.state}
function deposited(rate=4){const s=createInitialState(42,0);s.balances.crystals=6000;s.safe.rate=rate;return run(s,{type:'safe-deposit',amount:3000})}
it.each([[4,120],[15,450]])('pays a simple 7-day week at %s%% without withdrawing or compounding principal',(rate,reward)=>{
 const s=deposited(rate),out=run(s,{type:'safe-settle'},7)
 expect(out.safe.ready).toBe(reward);expect(out.safe.principal).toBe(3000);expect(out.safe.accrued).toBe(0);expect(s.safe.ready).toBe(0)
})
it('skips unseen nights, pays once after ten days and keeps three days in the next week',()=>{
 const s=deposited(10),out=run(s,{type:'safe-settle'},10)
 expect(out.safe.ready).toBe(300);expect(out.safe.accrued).toBe(90_000);expect(out.safe.weekStart).toBe(date(7));expect(out.safe.rate).toBe(10)
})
it('applies good today immediately, bad/missing only yesterday, each once and within 4–15',()=>{
 let s=createInitialState(1,0)
 s=run(s,{type:'safe-settle',feed:feed(0,true)});expect(s.safe.rate).toBe(5)
 expect(safeNeedsSettle(s.safe,feed(0,true))).toBe(false)
 s=run(s,{type:'safe-settle',feed:feed(1)});expect(s.safe.rate).toBe(5)
 s=run(s,{type:'safe-settle',feed:feed(2)});expect(s.safe.rate).toBe(5)
 s=run(s,{type:'safe-settle',feed:feed(2,true)});expect(s.safe.rate).toBe(6)
 s=run(s,{type:'safe-settle',feed:feed(2,false)});expect(s.safe.rate).toBe(6)
 s.safe.rate=15;s=run(s,{type:'safe-settle',feed:feed(3,true,true)});expect(s.safe.rate).toBe(15)
 s.safe.rate=4;s=run(s,{type:'safe-settle',feed:feed(5)});expect(s.safe.rate).toBe(4)
})
it('accrues first, then changes rate, and a top-up works only from the following day',()=>{
 let s=createInitialState(42,0);s.balances.crystals=4000;s=run(s,{type:'safe-deposit',amount:1000})
 s=run(s,{type:'safe-deposit',amount:2000,feed:feed(1,true)})
 expect(s.safe.accrued).toBe(4000);expect(s.safe.rate).toBe(5);expect(s.safe.weekStart).toBe(start)
 s=run(s,{type:'safe-settle',feed:feed(2,false,true)});expect(s.safe.accrued).toBe(19_000)
})
it('withdraws on day six, burns only pending units and retains rate and ready',()=>{
 const s=deposited(8);s.safe.ready=17;s.safe.lastNight=date(5)
 const out=run(s,{type:'safe-withdraw'},6)
 expect(out.balances.crystals).toBe(6000);expect(out.safe).toEqual({...s.safe,principal:0,accrued:0,weekStart:null,lastDay:date(6),lastNight:date(5)})
 const collected=run(out,{type:'safe-collect'},6);expect(collected.balances.crystals).toBe(6017);expect(collected.safe.ready).toBe(0)
})
it('rejects excess, fractional, unfunded and repeated deposits/withdrawals/collections without mutation, and ignores phone day',()=>{
 const s=deposited(),before=structuredClone(s)
 for(const command of [{type:'safe-deposit',amount:1},{type:'safe-deposit',amount:.5},{type:'safe-deposit',amount:3000,expectedPrincipal:0},{type:'safe-settle',feed:feed(-1)}] as SafeCommand[]){expect(applyCommand(s,{...command,feed:command.feed??feed(0)},0).ok).toBe(false);expect(s).toEqual(before)}
 const empty=createInitialState(1,0)
 expect(applyCommand(empty,{type:'safe-deposit',amount:1,feed:feed(0)},0).ok).toBe(false)
 expect(applyCommand(s,{type:'safe-withdraw'},0,economyConfig,date(100)).ok).toBe(false)
 const withdrawn=run(s,{type:'safe-withdraw',expectedPrincipal:3000})
 expect(applyCommand(withdrawn,{type:'safe-withdraw',expectedPrincipal:3000,feed:feed(0)},0).ok).toBe(false)
 const same=run(s,{type:'safe-settle'});expect(same.safe).toEqual(s.safe)
})
it('migrates v21 losslessly with an empty safe',()=>{
 const s=createInitialState(42,0);s.balances.crystals=1234;s.summonPity=29;s.wishlist=['lyra'];s.factionChest.bought=2;s.factionChest.eventId='2026-12-21';s.heroes.lyra={level:3,stars:2,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const {safe,...rest}=s;void safe
 const old={...rest,schemaVersion:21},copy=structuredClone(old),result=migrateEnvelope({schemaVersion:21,savedAtMs:0,data:old},24)
 expect(result).toEqual({ok:true,value:{schemaVersion:24,savedAtMs:0,data:{...old,schemaVersion:24,safe:initialSafe()}}});expect(old).toEqual(copy)
})
it('delays a recorded late night, rejects a repeated sub-limit deposit, and never compounds ready money',()=>{
 let s=createInitialState(2,0);s.balances.crystals=2000;s.safe.rate=8
 const bad={...feed(0),today:{...night(date(0)),sleep_logged:true}}
 const command={type:'safe-deposit' as const,amount:500,expectedPrincipal:0,feed:bad}
 s=run(s,command);expect(s.safe.rate).toBe(8);expect(s.safe.lastNight).toBe(date(-1))
 const old=structuredClone(s);expect(applyCommand(s,command,0).ok).toBe(false);expect(s).toEqual(old)
 s=run(s,{type:'safe-settle',feed:{...feed(1),yesterday:bad.today}});expect(s.safe.rate).toBe(8)
 const fortnight=run(deposited(),{type:'safe-settle'},14)
 expect(fortnight.safe.ready).toBe(240);expect(fortnight.safe.principal).toBe(3000)
 const collected=run(fortnight,{type:'safe-collect'},14),snapshot=structuredClone(collected)
 expect(applyCommand(collected,{type:'safe-collect',feed:feed(14)},0).ok).toBe(false);expect(collected).toEqual(snapshot)
})

it('uses the specified level prices, total credit cost and capacities',()=>{
 expect([0,50,100].map(level=>safeCapacity(level))).toEqual([3000,6500,10000])
 for(const [level,credits,essence] of [[0,500,0],[9,1000,100],[49,21714,500],[99,1018408,1000]])expect(safeUpgradeCost(level!,1)).toEqual({levels:1,credits,essence})
 expect(Array.from({length:100},(_,level)=>safeUpgradeCost(level)!.credits).reduce((a,b)=>a+b,0)).toBe(13742308)
})
it.each([[0,1,1],[0,10,10],[95,10,100]] as const)('upgrades from %s by ×%s to %s atomically and rejects an old command',(level,levels,target)=>{
 const state=createInitialState(42,0);state.safe.level=level;state.balances.credits=20_000_000;state.balances.essence=10_000
 const command={type:'safe-upgrade' as const,levels,expectedLevel:level,feed:feed(0)},cost=safeUpgradeCost(level,levels)!,before=structuredClone(state)
 const next=run(state,command)
 expect(next.safe.level).toBe(target)
 expect(next.balances.credits).toBe(state.balances.credits-cost.credits);expect(next.balances.essence).toBe(state.balances.essence-cost.essence)
 expect(state).toEqual(before)
 const copy=structuredClone(next)
 expect(applyCommand(next,command,0)).toEqual({ok:false,error:'INVALID_COMMAND'});expect(next).toEqual(copy)
})
it('refuses a whole batch when either resource is short, and refuses at the maximum without any mutation',()=>{
 for(const [level,levels,missing] of [[0,10,'credits'],[9,1,'essence'],[95,10,'essence'],[100,1,null]] as const){
  const state=deposited();state.safe.level=level;state.balances.credits=20_000_000;state.balances.essence=10_000
  if(missing)state.balances[missing]=safeUpgradeCost(level,levels)![missing]-1
  const before=structuredClone(state)
  expect(applyCommand(state,{type:'safe-upgrade',levels,expectedLevel:level,feed:feed(3)},0)).toEqual({ok:false,error:level===100?'MAX_LEVEL':'INSUFFICIENT_RESOURCES'})
  expect(state).toEqual(before) // Refused settlement, clocks, week and wallets are all untouched.
 }
})
it('accepts deposits above 3000 only with the required capacity and pays 1500 on 10000 at 15%',()=>{
 let state=createInitialState(1,0);state.balances.crystals=20_000;state.balances.credits=20_000_000;state.balances.essence=10_000
 const command={type:'safe-deposit' as const,amount:3070,feed:feed(0)}
 expect(applyCommand(state,command,0).ok).toBe(false)
 state=run(state,{type:'safe-upgrade',levels:1,expectedLevel:0})
 state=run(state,command);expect(state.safe.principal).toBe(3070)
 const full=createInitialState(2,0);full.safe.level=100;full.safe.rate=15;full.balances.crystals=10_000
 const paid=run(run(full,{type:'safe-deposit',amount:10_000}),{type:'safe-settle'},7)
 expect(paid.safe.ready).toBe(1500);expect(paid.safe.principal).toBe(10_000)
 expect(applyCommand(paid,{type:'safe-deposit',amount:1,feed:feed(7)},0).ok).toBe(false)
})
it('settles before an upgrade, and upgrading mid-week changes only the level in the settled safe',()=>{
 let state=deposited();state.balances.credits=20_000;state.balances.essence=100;state.safe.ready=51
 state=run(state,{type:'safe-settle'},3)
 expect(state.safe.accrued).toBe(36_000)
 const next=run(state,{type:'safe-upgrade',levels:10,expectedLevel:0},3)
 expect(next.safe).toEqual({...state.safe,level:10})
 const direct=deposited();direct.balances.credits=500
 const upgraded=run(direct,{type:'safe-upgrade',levels:1,expectedLevel:0},3)
 expect(upgraded.safe.accrued).toBe(36_000);expect(upgraded.safe.weekStart).toBe(start)
})
it('forgives the first missed night, reduces the next two, and resets after a good night or unseen gap',()=>{
 let state=createInitialState(1,0);state.safe.rate=10
 state=run(state,{type:'safe-settle'},0)
 state=run(state,{type:'safe-settle'},1);expect(state.safe).toMatchObject({rate:10,missed:true,lastNight:date(0)})
 state=run(state,{type:'safe-settle'},2);expect(state.safe.rate).toBe(9)
 state=run(state,{type:'safe-settle'},3);expect(state.safe.rate).toBe(8)
 state=run(state,{type:'safe-settle',feed:feed(3,true)});expect(state.safe).toMatchObject({rate:9,missed:false,lastNight:date(3)})
 state=run(state,{type:'safe-settle'},5);expect(state.safe).toMatchObject({rate:9,missed:true,lastNight:date(4)})
 state=run(state,{type:'safe-settle'},9);expect(state.safe).toMatchObject({rate:9,missed:true,lastNight:date(8)})
 state=run(state,{type:'safe-settle'},10);expect(state.safe.rate).toBe(8)
 state.safe.rate=4;state=run(state,{type:'safe-settle'},11);expect(state.safe.rate).toBe(4)
 state.safe.rate=15;state=run(state,{type:'safe-settle',feed:feed(11,true)});expect(state.safe).toMatchObject({rate:15,missed:false})
})
