import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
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
it('renders a fixed Vale figure, one comfort background and a spacer above the panels',async()=>{
 const cabins=initialCabins();trustData(cabins).heroes.vale={...emptyRelationship(),comfort:2}
 const screen=mount(CabinRoom,{props:{hero:{id:'vale',name:'Вейл',faction:'abyss',rarity:'SR',owned:true},cabins,artUrl:name=>name+'.webp'}})
 expect(screen.get('.cabin-background').attributes('src')).toBe('cabin-abyss-2.webp')
 expect(screen.find('.cabin-stage-background').exists()).toBe(false)
 expect(screen.findAll('.cabin-background')).toHaveLength(1)
 expect(screen.get('.cabin-figure').classes()).toContain('cabin-figure-fixed')
 expect(screen.get('.cabin-content-spacer').attributes('aria-hidden')).toBe('true')
 expect(screen.get('.cabin-content-spacer').classes()).not.toContain('cabin-content-spacer-compact')
 expect(screen.get('.cabin-figure').attributes('src')).toBe('vale-fig-1.webp')
 const image=screen.get('.cabin-figure').element as HTMLImageElement
 Object.defineProperties(image,{naturalWidth:{value:297},naturalHeight:{value:1080}})
 await screen.get('.cabin-figure').trigger('load')
 expect(screen.get('.cabin-figure').attributes('style')).toContain('--cabin-figure-source-height: 1080px')
 expect(screen.get('.cabin-figure').attributes('style')).toContain('--cabin-figure-ratio: 0.275')
 expect(screen.find('.figure-shadow').exists()).toBe(false)
 expect(screen.find('.cabin-hero-art').exists()).toBe(false)
 trustData(cabins).heroes.vale!.comfort=5
 await screen.setProps({cabins:JSON.parse(JSON.stringify(cabins)),phase:'sleep'})
 expect(screen.get('.cabin-background').attributes('src')).toBe('cabin-abyss-5.webp')
 expect(screen.get('.cabin-room').classes()).toContain('sleeping')
 screen.unmount()
})
it('uses only the background and a compact spacer for heroes without a figure',()=>{
 const screen=mount(CabinRoom,{props:{hero:{id:'echo',name:'Эхо',faction:'forge',rarity:'SR',owned:true},artUrl:name=>name+'.webp'}})
 expect(screen.find('.cabin-hero-art').exists()).toBe(false)
 expect(screen.get('.cabin-background').attributes('src')).toBe('cabin-forge.webp')
 expect(screen.get('.cabin-content-spacer').classes()).toContain('cabin-content-spacer-compact')
 expect(screen.find('.cabin-figure').exists()).toBe(false)
 expect(screen.find('.cabin-stage').exists()).toBe(false)
 screen.unmount()
})

it('tracks the real header height and disconnects its observer on exit',async()=>{
 let notify!:()=>void,height=72
 const observe=vi.fn(),disconnect=vi.fn()
 vi.stubGlobal('ResizeObserver',class{constructor(callback:()=>void){notify=callback}observe=observe;disconnect=disconnect})
 const bounds=vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({height} as DOMRect))
 const screen=mount(CabinRoom,{props:{hero:{id:'vale',name:'Вейл',faction:'abyss',rarity:'SR',owned:true},artUrl:name=>name+'.webp'}})
 try{
  await screen.vm.$nextTick()
  expect(observe).toHaveBeenCalledExactlyOnceWith(screen.get('.cabin-room-header').element)
  expect(screen.get('.cabin-room').attributes('style')).toContain('--cabin-header-height: 72px')
  height=96;notify();await screen.vm.$nextTick()
  expect(screen.get('.cabin-room').attributes('style')).toContain('--cabin-header-height: 96px')
 }finally{screen.unmount();bounds.mockRestore();vi.unstubAllGlobals()}
 expect(disconnect).toHaveBeenCalledOnce()
})
