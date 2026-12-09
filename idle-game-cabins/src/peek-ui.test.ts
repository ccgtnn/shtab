import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { initialCabins,emptyRelationship,peekWindows,type CabinsState,type CabinsFacts } from './logic'
import TrustInteraction from './TrustInteraction.vue'
import CabinRoom from './CabinRoom.vue'
import { stories } from './content/stories'
const state:CabinsState={version:3,data:{...{heroes:{},completed:[],requestAnchor:null},heroes:{vale:{...emptyRelationship(),clues:[0]}}}}
const base={state,heroId:'vale',trust:0,artUrl:(id:string)=>id+'.webp',day:'2026-12-09',busy:false}
it.each([true,false])('shows question → reply → choices → authored reaction and outcome (%s)',async good=>{
 const dispatch=vi.fn(()=>true),topic=stories.vale!.topics[0]!
 const w=mount(TrustInteraction,{props:{...base,topic:0,dispatch}})
 expect(w.text()).toContain(topic.question);expect(w.text()).not.toContain(topic.reply)
 await w.get('.trust-button').trigger('click');expect(w.text()).toContain(topic.reply);expect(w.text()).not.toContain(topic.good)
 await w.get('.trust-button').trigger('click')
 const choices=w.findAll('.trust-button');expect(choices).toHaveLength(2)
 expect(choices[0]!.get('[aria-label="Есть подсказка"]').text()).toBe('👁');expect(choices[1]!.find('[aria-label="Есть подсказка"]').exists()).toBe(false)
 await choices[good?0:1]!.trigger('click')
 expect(w.text()).toContain(good?topic.goodReaction:topic.badReaction)
 expect(w.text()).toContain(good?'✓ Тема открыта · +2 доверия':'Можно вернуться завтра')
 expect(w.text()).not.toContain('Вы правда слушали!');expect(dispatch).toHaveBeenCalledOnce();w.unmount()
})
it('shows a dim inactive peek without times, then claims it and falls back from missing scene art',async()=>{
 const day='2026-12-09',window=peekWindows(day,['vale'])[0]!,dispatch=vi.fn(()=>true)
 const facts:CabinsFacts={serverDay:day,nowMs:window.startMs-1,ownedHeroes:['vale'],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}}
 const w=mount(CabinRoom,{props:{hero:{id:'vale',name:'Вейл',faction:'abyss',rarity:'SR',owned:true},cabins:initialCabins(),artUrl:base.artUrl,facts,dispatch}})
 expect(w.get('[aria-label="Подсмотреть"]').attributes('disabled')).toBeDefined();expect(w.text()).toContain('загляни позже');expect(w.text()).not.toMatch(/\d\d:\d\d/)
 await w.setProps({facts:{...facts,nowMs:window.startMs}})
 await w.get('[aria-label="Подсмотреть"]').trigger('click')
 expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'peek',day,heroId:'vale'})
 const art=w.get('.peek-art');expect(art.attributes('src')).toBe('peek-vale-1.webp')
 await art.trigger('error');expect(art.attributes('src')).toBe('hero-vale-home.webp')
 expect(w.text()).toContain('Подсказка: '+stories.vale!.topics[0]!.clue.hint);w.unmount()
})
it('shows a useful failure message rather than silent gift rejection',async()=>{
 const {dailyEvents}=await import('./logic'),event=dailyEvents(base.day,['vale']).find(e=>e.kind==='gift')!
 const w=mount(TrustInteraction,{props:{...base,event,dispatch:()=>false}})
 await w.findAll('.trust-button')[0]!.trigger('click');expect(w.get('[role="status"]').text()).toContain('Действие недоступно');w.unmount()
})
