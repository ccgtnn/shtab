import { expect,it } from 'vitest'
import { initialCabins,emptyRelationship,applyCabins,upgradeCabins,trustData,relationship,newYearGiftDay,newYearGiftAvailable,newYearGiftCrystals,newYearSceneAvailable,cabinHolidayYear,holidayGreeting,newYearScene,hash,type CabinsFacts } from './logic'
function state(trust=25,id='vale'){
 const state=initialCabins();trustData(state).heroes[id]={...emptyRelationship(),trust};return state
}
const facts=(day:string,id='vale'):CabinsFacts=>({serverDay:day,nowMs:Date.parse(day+'T12:00:00Z'),ownedHeroes:[id],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}})
it.each([['2026-12-18',true,false],['2026-12-31',true,true],['2027-01-01',false,true],['2027-01-14',false,true],['2027-01-15',false,false]])('uses holiday windows on %s',(day,greeting,scene)=>{
 expect(!!holidayGreeting(day!,'vale')).toBe(greeting)
 expect(!!cabinHolidayYear(day!,true)).toBe(scene)
 expect(newYearSceneAvailable(state(),facts(day!),'vale')).toBe(scene)
})
it('picks deterministic personal and shared greetings and eight-line scenes',()=>{
 for(const id of ['vale','echo','lyra'])expect(holidayGreeting('2026-12-18',id)).toBe(holidayGreeting('2026-12-18',id))
 expect(newYearScene('vale')).toHaveLength(8);expect(newYearScene('echo')).toHaveLength(8)
 expect(newYearScene('lyra')).toEqual([])
})
it.each([[24,0],[25,300],[49,300],[50,500],[99,500],[100,1000]])('grants the exact gift tier for trust %s',(trust,crystals)=>{
 const s=state(trust),day=newYearGiftDay('2026','vale'),f=facts(day)
 expect(Number(day.slice(8))).toBe(24+hash('2026|vale|ny-gift')%8)
 expect(newYearGiftCrystals(trust!)).toBe(crystals)
 expect(newYearGiftAvailable(s,f,'vale')).toBe(crystals!>0)
 const out=applyCabins(s,{type:'ny-gift',day,heroId:'vale'},f)
 if(!crystals){expect(out).toBeNull();return}
 expect(out?.grant.crystals).toBe(crystals)
 expect(applyCabins(out!.state,{type:'ny-gift',day,heroId:'vale'},f)).toBeNull()
 expect(trustData(out!.state).nyGifts['2026']).toEqual(['vale'])
 expect(trustData(s).nyGifts).toEqual({})
})
it('rejects wrong and missed gift days, unowned heroines and previous-year actions',()=>{
 const s=state(),day=newYearGiftDay('2026','vale')
 for(const f of [facts('2027-01-01'),facts('2026-12-23'),{...facts(day),ownedHeroes:[]},facts('2027-12-24')])expect(applyCabins(s,{type:'ny-gift',day,heroId:'vale'},f)).toBeNull()
 expect(applyCabins(s,{type:'ny-gift',day:'2025-12-24',heroId:'vale'},facts(day))).toBeNull()
})
it.each(['vale','echo'])('finishes %s scene once per season and adds five trust',id=>{
 const s=state(25,id),f=facts('2026-12-31',id),action={type:'ny-scene',day:f.serverDay,heroId:id}
 const out=applyCabins(s,action,f)!
 expect(relationship(out.state,id).trust).toBe(30)
 expect(applyCabins(out.state,action,f)).toBeNull()
 expect(applyCabins(out.state,{...action,day:'2027-01-14'},facts('2027-01-14',id))).toBeNull()
 expect(newYearSceneAvailable(out.state,facts('2027-12-31',id),id)).toBe(true)
 expect(relationship(s,id).trust).toBe(25)
 expect(newYearSceneAvailable(state(24,id),f,id)).toBe(false)
})
it('migrates v3 losslessly and leaves the old data unchanged',()=>{
 const current=state(62),{nyGifts,nyScenes,...data}=trustData(current);void nyGifts;void nyScenes
 for(const room of Object.values(data.heroes)){
  const legacy=room as Partial<typeof room>;delete legacy.arcs;delete legacy.flags;delete legacy.sceneDay
 }
 const old={version:3,data},before=JSON.stringify(old),out=upgradeCabins(old)
 expect(out.version).toBe(5)
 expect(relationship(out,'vale')).toMatchObject({trust:62,arcs:{},flags:[],sceneDay:null})
 expect(JSON.stringify(old)).toBe(before)
})
