import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { cabinBackgroundFor,figureFor,layeredCabinFactions,initialCabins,emptyRelationship,trustData } from './logic'
import CabinRoom from './CabinRoom.vue'
it('uses the original level-one background and the four Abyss comfort layers',()=>{
 expect(layeredCabinFactions).toEqual(['abyss'])
 expect([1,2,3,4,5].map(level=>cabinBackgroundFor('abyss',level))).toEqual(['cabin-abyss','cabin-abyss-2','cabin-abyss-3','cabin-abyss-4','cabin-abyss-5'])
 for(const faction of ['aurora','forge','nebula'])for(const level of [1,2,3,4,5])expect(cabinBackgroundFor(faction,level)).toBe('cabin-'+faction)
})
it('has an extensible figure stage lookup, with one Vale stage at every trust level',()=>{
 for(const trust of [0,10,25,50,75,100])expect(figureFor('vale',trust)).toBe('vale-fig-1')
 for(const id of ['echo','lyra','future-hero'])expect(figureFor(id,100)).toBeNull()
})
it('renders Vale as a figure above the full-width room stage and changes the background with comfort',async()=>{
 const cabins=initialCabins();trustData(cabins).heroes.vale={...emptyRelationship(),comfort:2}
 const screen=mount(CabinRoom,{props:{hero:{id:'vale',name:'Вейл',faction:'abyss',rarity:'SR',owned:true},cabins,artUrl:name=>name+'.webp'}})
 expect(screen.get('.cabin-background').attributes('src')).toBe('cabin-abyss-2.webp')
 expect(screen.get('.cabin-stage-background').attributes('src')).toBe('cabin-abyss-2.webp')
 expect(screen.get('.cabin-figure').attributes('src')).toBe('vale-fig-1.webp')
 expect(screen.find('.figure-shadow').exists()).toBe(true)
 expect(screen.find('.cabin-hero-art').exists()).toBe(false)
 trustData(cabins).heroes.vale!.comfort=5
 await screen.setProps({cabins:JSON.parse(JSON.stringify(cabins)),phase:'sleep'})
 expect(screen.get('.cabin-stage-background').attributes('src')).toBe('cabin-abyss-5.webp')
 expect(screen.get('.cabin-room').classes()).toContain('sleeping')
 screen.unmount()
})
it('keeps the rectangular art for heroes without a figure',()=>{
 const screen=mount(CabinRoom,{props:{hero:{id:'echo',name:'Эхо',faction:'forge',rarity:'SR',owned:true},artUrl:name=>name+'.webp'}})
 expect(screen.get('.cabin-hero-art img').attributes('src')).toBe('hero-echo-home.webp')
 expect(screen.find('.cabin-figure').exists()).toBe(false)
 expect(screen.find('.cabin-stage').exists()).toBe(false)
 screen.unmount()
})
