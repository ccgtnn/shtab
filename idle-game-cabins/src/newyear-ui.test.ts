import { mount } from '@vue/test-utils'
import { computed,defineComponent,h,ref } from 'vue'
import { expect,it,vi } from 'vitest'
import CabinRoom from './CabinRoom.vue'
import { initialCabins,trustData,emptyRelationship,newYearGiftDay,applyCabins,relationship,type CabinsFacts } from './logic'
it('receives the scheduled gift and completes a holiday scene with fallback art',async()=>{
 const cabins=ref(initialCabins());trustData(cabins.value).heroes.vale={...emptyRelationship(),trust:25}
 const day=ref(newYearGiftDay('2026','vale'))
 const facts=computed<CabinsFacts>(()=>({serverDay:day.value,nowMs:Date.parse(day.value+'T12:00:00Z'),today:null,yesterday:null,ownedHeroes:['vale'],balances:{credits:0,heroXp:0,essence:0,crystals:0}}))
 const dispatch=vi.fn(async(action:unknown)=>{const out=applyCabins(cabins.value,action,facts.value);if(!out)return false;cabins.value=out.state;return true})
 const hero={id:'vale',name:'Вейл',faction:'abyss',rarity:'SSR' as const,owned:true}
 const root=defineComponent({setup:()=>()=>h(CabinRoom,{hero,cabins:cabins.value,facts:facts.value,artUrl:id=>id+'.webp',dispatch})})
 const w=mount(root)
 const button=(text:string)=>w.findAll('button').find(button=>button.text().includes(text))!
 expect(button('Подарок тебе').exists()).toBe(true)
 await button('Подарок тебе').trigger('click');await vi.waitFor(()=>expect(trustData(cabins.value).nyGifts['2026']).toEqual(['vale']))
 expect(w.findAll('button').some(b=>b.text().includes('Подарок тебе'))).toBe(false)
 day.value='2026-12-31';await w.vm.$nextTick()
 await button('Новогодняя сценка').trigger('click')
 expect(w.get('[role="dialog"]').text()).toContain('точильный камень')
 const art=w.get('.ny-story>img');expect(art.attributes('src')).toBe('hero-vale-newyear.webp')
 await art.trigger('error');expect(art.attributes('src')).toBe('hero-vale-home.webp')
 await button('Завершить').trigger('click');await vi.waitFor(()=>expect(relationship(cabins.value,'vale').trust).toBe(30))
 expect(w.find('[role="dialog"]').exists()).toBe(false)
 w.unmount()
})
