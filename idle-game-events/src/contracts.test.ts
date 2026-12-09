import { expect,it } from 'vitest'
import { activeSeason,adventAvailability,claimAdvent,seasonGameDay } from './seasons'
import { seasonCalendar } from './season-calendar'
import { factionChestSchedule,planFactionChest } from './faction-chests'
import { initialEvents,lightTree,treeBreakdown } from './tree'
import type { SeasonsConfig,TreeDayFacts,FactionChestFacts } from './contracts'
const config:SeasonsConfig={seasons:seasonCalendar,training:{utcOffsetHours:5},dailyLogin:{crystals:50}}
it('uses only the supplied configuration and returns independent advent rewards without changing history',()=>{
 const claimed={'2026':[1]},before=JSON.stringify(claimed)
 expect(claimAdvent(claimed,1,'2026-12-20',config.seasons)).toBeNull()
 expect(claimAdvent(claimed,2,'2026-12-18',config.seasons)).toBeNull()
 const gift=claimAdvent(claimed,2,'2026-12-20',config.seasons)!
 expect(gift).toEqual({year:'2026',day:2,crystals:0,items:{ticket:1}})
 gift.items.ticket=0
 expect(seasonCalendar.advent[1]!.items.ticket).toBe(1)
 expect(JSON.stringify(claimed)).toBe(before)
 expect(adventAvailability(claimed,14,'2027-01-14',config.seasons)).toBe('available')
 expect(activeSeason('2026-12-18',config).eventYear).toBe(2026)
 const shifted={...config,training:{utcOffsetHours:-3},dailyLogin:{crystals:123}}
 expect(seasonGameDay(0,shifted)).not.toBe(seasonGameDay(0,config))
 expect(activeSeason('2026-12-17',shifted).dailyCrystals).toBe(123)
})
it('plans a deterministic faction purchase without changing the supplied resources or chest',()=>{
 const event=factionChestSchedule(2026)[0]!
 const facts:FactionChestFacts={chest:{eventId:null,bought:0,rng:42},crystals:3500,prices:[3500],heroes:[{id:'test-hero',rarity:'SSR',faction:event.faction}]}
 const before=JSON.stringify(facts),command={type:'faction-chest-buy' as const,eventId:event.id,index:0}
 const result=planFactionChest(facts,command,event.id)
 expect(result).toEqual(planFactionChest(facts,command,event.id))
 expect(result).toMatchObject({price:3500,heroId:'test-hero',chest:{eventId:event.id,bought:1}})
 expect(planFactionChest({...facts,crystals:3499},command,event.id)).toBe('INSUFFICIENT_RESOURCES')
 expect(JSON.stringify(facts)).toBe(before)
})
it('calculates and applies tree lights from prepared facts without a feed or mutable input',()=>{
 const today:TreeDayFacts={day:'2026-12-18',bedtime:true,idealSleep:true,mainTask:true,barbell:true,habitsRatio:1,pushups:25,squats:25}
 const state=initialEvents(),before=JSON.stringify({state,today})
 expect(treeBreakdown(today).map(part=>part.lights)).toEqual([15,15,10,10,10])
 const result=lightTree(state,today.day,{serverDay:today.day,today,yesterday:null})!
 expect(result).toMatchObject({delta:60,crystals:300,state:{version:1,data:{'2026':{lights:60,level:1}}}})
 expect(JSON.stringify({state,today})).toBe(before)
})
