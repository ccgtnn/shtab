import { expect,it } from 'vitest'
import { dayOrdinal,dayFromOrdinal } from '../../idle-game/src/core'
import { applyCommand,createInitialState,economyConfig,factionChestSchedule,factionChestWindow,heroDefinition,migrateEnvelope } from '../../idle-game/src/meta/index'
const events=factionChestSchedule(2026)
const run=(state:ReturnType<typeof createInitialState>,index:number,event=events[0]!,day=event.id)=>applyCommand(state,{type:'faction-chest-buy',eventId:event.id,index},0,economyConfig,day)
it.each([2026,2027,2028,2029,2030])('has eight deterministic spaced Monday weeks and two of every faction in game year %s',year=>{
 const schedule=factionChestSchedule(year)
 expect(schedule).toEqual(factionChestSchedule(year));expect(schedule).toHaveLength(8)
 for(let i=0;i<8;i++){
  const e=schedule[i]!
  expect((dayOrdinal(e.id)+3)%7).toBe(0);expect(dayOrdinal(e.end)-dayOrdinal(e.id)).toBe(6)
  expect(e.id>='2026-12-21').toBe(true)
  expect(e.season).toBe(Math.floor(i/2))
  const months=[['12','01','02'],['03','04','05'],['06','07','08'],['09','10','11']][e.season]!
  expect(months).toContain(e.id.slice(5,7));expect(months).toContain(e.end.slice(5,7))
  if(i){expect(e.faction).not.toBe(schedule[i-1]!.faction);expect(dayOrdinal(e.id)-dayOrdinal(schedule[i-1]!.end)).toBeGreaterThan(1)}
 }
 for(const f of ['aurora','abyss','forge','nebula'])expect(schedule.filter(e=>e.faction===f)).toHaveLength(2)
})
it('announces seven days before the event, with no active sale before Monday',()=>{
 const e=events[0]!,day=dayFromOrdinal(dayOrdinal(e.id)-7)
 expect(factionChestWindow(day)).toMatchObject({active:false,days:7,event:e})
 expect(factionChestWindow(e.end)).toMatchObject({active:true,days:1})
})
it('charges all five prices, grants only the faction SSR, isolates pity/RNG and rejects old indices atomically',()=>{
 let s=createInitialState(42,0);s.balances.crystals=30_000;s.summonPity=29;s.wishlist=['lyra','nox']
 const summonRng=s.summonRng
 for(let index=0;index<5;index++){
  const old=structuredClone(s),r=run(s,index)
  expect(r.ok).toBe(true);if(!r.ok)throw Error(r.error)
  expect(s).toEqual(old);s=r.value.state
  expect(s.balances.crystals).toBe(old.balances.crystals-economyConfig.factionChest.prices[index]!)
  expect(s.factionChest.bought).toBe(index+1)
  const hero=heroDefinition(s.lastSummon[0]!.id)!
  expect(hero.rarity).toBe('SSR');expect(hero.faction).toBe(events[0]!.faction)
  expect(s.summonPity).toBe(29);expect(s.summonRng).toBe(summonRng);expect(s.wishlist).toEqual(['lyra','nox'])
  const before=structuredClone(s);expect(run(s,index).ok).toBe(false);expect(s).toEqual(before)
 }
 expect(run(s,5).ok).toBe(false)
 const next=run(s,0,events[1]);expect(next.ok).toBe(true)
 if(next.ok){expect(next.value.state.factionChest.bought).toBe(1);expect(run(next.value.state,0,events[0]).ok).toBe(false)}
})
it('rejects a wrong event, no money, non-integer index and an expired or future day without mutation',()=>{
 const s=createInitialState(1,0),old=structuredClone(s)
 for(const [index,event,day] of [[0,events[0]!,events[0]!.id],[0,events[1]!,events[0]!.id],[.5,events[0]!,events[0]!.id],[0,events[0]!,'2026-12-08']] as const){expect(run(s,index,event,day).ok).toBe(false);expect(s).toEqual(old)}
})
it('migrates v20 without changing heroes, balance, wishes or pity 29 (21 to go)',()=>{
 const s=createInitialState(42,0);s.balances.crystals=4321;s.summonPity=29;s.wishlist=['lyra','nox'];s.heroes.lyra={level:4,stars:2,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const {factionChest,...rest}=s;void factionChest
 const old={...rest,schemaVersion:20},copy=structuredClone(old),r=migrateEnvelope({schemaVersion:20,savedAtMs:0,data:old})
 expect(r.ok).toBe(true);if(!r.ok)throw Error(r.error)
 expect(r.value.data).toEqual({...s,cabins:{version:1,data:{}},factionChest:{eventId:null,bought:0,rng:s.factionChest.rng}})
 expect(old).toEqual(copy);expect(economyConfig.summon.pityLimit-s.summonPity).toBe(21)
})
