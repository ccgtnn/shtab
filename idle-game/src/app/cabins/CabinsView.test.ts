import { mount } from '@vue/test-utils'
import { afterEach,beforeEach,expect,it,vi } from 'vitest'
import { createInitialState,economyConfig,zeroInvestment } from '../../meta'
import CabinsView from './CabinsView.vue'
import { greetings,greetingFor } from './greetings'
beforeEach(()=>{vi.useFakeTimers();vi.spyOn(globalThis,'scrollTo').mockImplementation(()=>{})})
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals()})
function state(){const s=createInitialState(42,0);for(const id of ['lyra','mia','seira'])s.heroes[id]={level:1,stars:1,breakthroughs:[],invested:zeroInvestment()};return s}
it('provides all 28 exact catalog greetings and a fallback for future recruits',()=>{
 expect(Object.keys(greetings)).toHaveLength(28)
 for(const hero of economyConfig.heroes.catalog)expect(greetings[hero.id],hero.id).toBeTruthy()
 expect(greetingFor('new-recruit')).toBe('Рада видеть вас, капитан')
})
it('shows total/deck counts, orders owned SSR/SR/R first and does not load empty portraits',()=>{
 const w=mount(CabinsView,{props:{state:state()}})
 expect(w.get('.screen-header').text()).toContain('3/28')
 expect(w.findAll('.cabin-deck')).toHaveLength(4)
 expect(w.findAll('.cabin-door')).toHaveLength(28)
 expect(w.findAll('.cabin-deck')[0]!.get('header').text()).toContain('3/7')
 expect(w.findAll('.cabin-deck')[0]!.findAll('.cabin-door').slice(0,3).map(d=>d.attributes('data-hero'))).toEqual(['lyra','seira','mia'])
 expect(w.findAll('.cabin-door.empty img')).toHaveLength(0)
 expect(w.findAll('.cabin-door img')).toHaveLength(3)
 expect(w.find('.cabin-background').exists()).toBe(false)
 w.unmount()
})
it('keeps an empty cabin shut, animates an occupied door, greets and restores the same list scroll',async()=>{
 const w=mount(CabinsView,{props:{state:state()}})
 const save=vi.spyOn(Storage.prototype,'setItem')
 await w.get('[data-hero="nox"]').trigger('click')
 expect(w.get('[role="status"]').text()).toBe('Каюта ждёт хозяйку')
 expect(w.find('.cabin-room').exists()).toBe(false)
 vi.spyOn(globalThis,'scrollY','get').mockReturnValue(520)
 await w.get('[data-hero="lyra"]').trigger('click')
 expect(w.get('[data-hero="lyra"]').classes()).toContain('opening')
 expect(w.find('.cabin-room').exists()).toBe(false)
 await vi.advanceTimersByTimeAsync(400)
 expect(w.get('.cabin-room').text()).toContain(greetings.lyra)
 expect(w.get('.cabin-background').attributes('src')).toContain('cabin-aurora.webp')
 expect(w.get('.cabin-background').attributes('loading')).toBe('lazy')
 await w.get('.cabin-room .screen-back').trigger('click')
 expect(w.find('.cabin-room').exists()).toBe(false)
 expect(globalThis.scrollTo).toHaveBeenLastCalledWith(0,520)
 expect(save).not.toHaveBeenCalled()
 w.unmount()
})
it('opens instantly with reduced motion and loads only the selected faction background',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}))
 const s=state();s.heroes.vespera={level:1,stars:1,breakthroughs:[],invested:zeroInvestment()}
 const w=mount(CabinsView,{props:{state:s}})
 await w.get('[data-hero="vespera"]').trigger('click')
 expect(w.get('.cabin-room .screen-header').text()).toContain('Каюта · Веспера')
 expect(w.get('.cabin-background').attributes('src')).toContain('cabin-abyss.webp')
 expect(w.get('.cabin-greeting p').text()).toBe(greetings.vespera)
 expect(w.find('.opening').exists()).toBe(false)
 w.unmount()
})
