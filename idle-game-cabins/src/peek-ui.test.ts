import { mount } from '@vue/test-utils'
import { afterEach,expect,it,vi } from 'vitest'
import { initialCabins,emptyRelationship,peekWindows,applyCabins,relationship,valeHeard,type CabinsState,type CabinsFacts } from './logic'
import TrustInteraction from './TrustInteraction.vue'
import CabinsView from './CabinsView.vue'
import { stories } from './content/stories'
const state:CabinsState={version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{vale:{...emptyRelationship(),clues:[0]}}}}
const base={state,heroId:'vale',trust:0,artUrl:(id:string)=>id+'.webp',day:'2026-12-09',busy:false}
it.each([true,false])('shows question → reply → choices → authored reaction and outcome (%s)',async good=>{
 const dispatch=vi.fn(()=>true),topic=stories.vale!.topics[0]!
 const w=mount(TrustInteraction,{props:{...base,topic:0,dispatch}})
 expect(w.text()).toContain(topic.question);expect(w.text()).not.toContain(topic.reply)
 await w.get('.trust-button').trigger('click');expect(w.text()).toContain(topic.reply);expect(w.text()).not.toContain(topic.good)
 await w.get('.trust-button').trigger('click')
 const choices=w.findAll('.trust-button');expect(choices).toHaveLength(2)
 expect(choices[0]!.get('[aria-label="Есть подсказка"]').text()).toBe('🎧');expect(choices[1]!.find('[aria-label="Есть подсказка"]').exists()).toBe(false)
 await choices[good?0:1]!.trigger('click')
 expect(w.text()).toContain(good?topic.goodReaction:topic.badReaction)
 expect(w.text()).toContain(good?'✓ Тема открыта · +2 доверия':'Можно вернуться завтра')
 expect(w.text()).not.toContain('Вы правда слушали!');expect(dispatch).toHaveBeenCalledOnce();w.unmount()
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
it('shows the ear only during availability and opens listening directly from the corridor',async()=>{
 const day='2026-12-09',window=peekWindows(day,['vale'])[0]!
 let cabins=initialCabins()
 let facts:CabinsFacts={serverDay:day,nowMs:window.startMs-1,ownedHeroes:['vale'],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}}
 const dispatch=vi.fn((action:unknown)=>{const out=applyCabins(cabins,action,facts);if(!out)return false;cabins=out.state;return true})
 vi.stubGlobal('matchMedia',()=>({matches:true}));vi.spyOn(globalThis,'scrollTo').mockImplementation(()=>{})
 const hero={id:'vale',name:'Вейл',faction:'abyss',rarity:'SR' as const,owned:true}
 const w=mount(CabinsView,{props:{heroes:[hero],cabins,artUrl:base.artUrl,facts,dispatch,phase:'day',nightDay:day,busy:false}})
 expect(w.find('button[aria-label="Подслушать"]').exists()).toBe(false)
 facts={...facts,nowMs:window.endMs};await w.setProps({facts})
 expect(w.find('button[aria-label="Подслушать"]').exists()).toBe(false)
 facts={...facts,nowMs:window.startMs};await w.setProps({facts})
 const ear=w.get('button[aria-label="Подслушать"]')
 expect(ear.text()).toBe('👂');expect(ear.element.parentElement?.classList.contains('cabin-door-slot')).toBe(true)
 await ear.trigger('click');await w.setProps({cabins})
 expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'peek',day,heroId:'vale'})
 expect(relationship(cabins,'vale')).toMatchObject({peekDay:day,flags:[valeHeard[0]!.flag]})
 expect(w.find('.cabin-room').exists()).toBe(false)
 expect(w.find('.listening-door').exists()).toBe(true)
 expect(w.text()).toContain('За дверью…');expect(w.text()).toContain(valeHeard[0]!.text)
 expect(w.find('button[aria-label="Подслушать"]').exists()).toBe(false)
 await w.findAll('.trust-overlay button').find(button=>button.text()==='Закрыть')!.trigger('click')
 await w.get('[data-hero="vale"]').trigger('click')
 expect(w.find('.cabin-room').exists()).toBe(true)
 expect(w.find('.cabin-room button[aria-label="Подслушать"]').exists()).toBe(false)
 expect(w.text()).not.toContain('загляни позже')
 w.unmount()
})
it('shows a useful failure message rather than silent gift rejection',async()=>{
 const {dailyEvents}=await import('./logic'),event=dailyEvents(base.day,['vale']).find(e=>e.kind==='gift')!
 const w=mount(TrustInteraction,{props:{...base,event,dispatch:()=>false}})
 await w.findAll('.trust-button')[0]!.trigger('click');expect(w.get('[role="status"]').text()).toContain('Действие недоступно');w.unmount()
})
