import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { initialCabins,emptyRelationship,dialogueFor,dailyEvents,dayFromNumber,dayNumber,type CabinEvent } from './logic'
import TrustInteraction from './TrustInteraction.vue'
function fixture(lie:boolean){
 const state={version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{vale:{...emptyRelationship(),trust:75}}}}
 for(let n=0;n<100;n++)for(const event of dailyEvents(dayFromNumber(dayNumber('2026-01-01')+n),['vale']))if(event.kind==='dialogue'&&dialogueFor(event,state).lie===lie)return {state,event}
 throw Error('Missing fixture')
}
it.each([true,false])('flashes once only when lying (%s), gates identical buttons and cleans up timers',async lie=>{
 vi.useFakeTimers()
 const {state,event}=fixture(lie),dispatch=vi.fn(()=>true)
 const w=mount(TrustInteraction,{props:{state,heroId:'vale',trust:75,artUrl:id=>id,day:event.day,busy:false,dispatch,event}})
 try{
  expect(w.find('.spark').exists()).toBe(false)
  expect(w.findAll('.trust-button').every(b=>b.attributes('disabled')!==undefined)).toBe(true)
  await vi.advanceTimersByTimeAsync(1000)
  expect(w.findAll('.spark')).toHaveLength(lie?1:0)
  await vi.advanceTimersByTimeAsync(525)
  expect(w.find('.spark').exists()).toBe(false)
  expect(w.findAll('.trust-button').every(b=>b.attributes('disabled')===undefined)).toBe(true)
  await vi.advanceTimersByTimeAsync(10000);expect(w.find('.spark').exists()).toBe(false)
  await w.findAll('.trust-button').find(b=>b.text()===(lie?'Врёт':'Правда'))!.trigger('click')
  await Promise.resolve();expect(dispatch).toHaveBeenCalledOnce()
 }finally{w.unmount();vi.useRealTimers()}
})
it('hides the story before showing three shuffled answers',async()=>{
 const state=initialCabins(),event=dailyEvents('2026-12-09',['lyra'])[0] as CabinEvent,dialogue=dialogueFor(event,state)
 const w=mount(TrustInteraction,{props:{state,heroId:'lyra',trust:0,artUrl:id=>id,day:event.day,busy:false,dispatch:()=>true,event}})
 expect(w.text()).toContain(dialogue.story)
 await w.get('.trust-button').trigger('click')
 expect(w.text()).not.toContain(dialogue.story)
 expect(w.findAll('.trust-button')).toHaveLength(3)
 expect(w.text()).toContain(dialogue.question);w.unmount()
})
it('uses a steady reduced-motion glow and exposes no repeat flash',async()=>{
 vi.useFakeTimers();vi.stubGlobal('matchMedia',()=>({matches:true}))
 const {state,event}=fixture(true)
 const w=mount(TrustInteraction,{props:{state,heroId:'vale',trust:75,artUrl:id=>id,day:event.day,busy:false,dispatch:()=>true,event}})
 try{await vi.advanceTimersByTimeAsync(1000);expect(w.get('.spark').classes()).toContain('steady');await vi.advanceTimersByTimeAsync(2000);expect(w.find('.spark').exists()).toBe(false)}finally{w.unmount();vi.useRealTimers();vi.unstubAllGlobals()}
})
