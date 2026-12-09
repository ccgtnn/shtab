import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { computed,defineComponent,h,nextTick,ref } from 'vue'
import { afterEach,expect,it,vi } from 'vitest'
import { createInitialState,zeroInvestment } from '../../meta'
import { useGameStore } from '../store'
import { useScreenNavigation } from '../use-screen-navigation'
import HomeScreen from '../HomeScreen.vue'
import { loadCabinsScreen } from '../../meta'
const CabinsView=(await loadCabinsScreen()).default
import { economyConfig,eveningPhase } from '../../meta'
import { artUrl } from '../ship/layout'
import { trainingClock } from '../training/clock'
import { gameClockKey } from './clock'
import { eveningPhrases,sleepingPhrases } from './phrases'
const at=(h:number,m=0)=>Date.UTC(2026,11,8,h-5,m)
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
function state(){const s=createInitialState(42,at(21));s.heroes.lyra={level:1,stars:1,breakthroughs:[],invested:zeroInvestment()};return s}
it('home uses the provided corrected training clock, keeps one companion through midnight and omits it without a crew',async()=>{
 const pinia=createPinia(),game=useGameStore(pinia),time=ref(at(21,59)),clock=computed(()=>trainingClock(time.value,0,null)),day=computed(()=>clock.value.day)
 game.auth='signed-in';game.view.state=state()
 const root=defineComponent({setup(){const navigation=useScreenNavigation(game,day);return()=>h(HomeScreen,{game,day:day.value,navigation})}})
 const w=mount(root,{global:{plugins:[pinia],provide:{[gameClockKey as symbol]:clock}}})
 try{
  expect(w.find('.evening-remark').exists()).toBe(false)
  time.value=at(22);await nextTick();expect(w.get('.home-ship').classes()).toContain('soft-evening')
  expect(eveningPhrases).toContain(w.get('.evening-remark span').text())
  const portrait=w.get('.evening-remark img').attributes('src')
  time.value=at(23);await nextTick();expect(sleepingPhrases).toContain(w.get('.evening-remark span').text())
  time.value=at(27,59);await nextTick();expect(w.get('.evening-remark img').attributes('src')).toBe(portrait)
  time.value=at(28);await nextTick();expect(w.find('.evening-remark').exists()).toBe(false)
  time.value=at(22);game.view.state=createInitialState(42,at(21));await nextTick();expect(w.find('.evening-remark').exists()).toBe(false)
 }finally{w.unmount()}
})
it('cabins remain accessible, change greeting at 22:00 and show sleep after 23:00 through 03:59',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));vi.spyOn(globalThis,'scrollTo').mockImplementation(()=>{})
 const time=ref(at(22)),clock=computed(()=>trainingClock(time.value,0,null))
 const root=defineComponent({setup:()=>()=>h(CabinsView,{cabins:state().cabins,heroes:economyConfig.heroes.catalog.map(hero=>({...hero,owned:!!state().heroes[hero.id]})),artUrl,phase:eveningPhase(clock.value.correctedNowMs),nightDay:clock.value.day,busy:false,dispatch:()=>{}})})
 const w=mount(root)
 try{
  await w.get('[data-hero="lyra"]').trigger('click')
  expect(eveningPhrases).toContain(w.get('.cabin-greeting p').text())
  time.value=at(23);await nextTick();expect(w.get('.cabin-room').classes()).toContain('sleeping');expect(w.get('.cabin-greeting p').text()).toBe('Спит. Загляни утром')
  time.value=at(27,59);await nextTick();expect(w.get('.cabin-greeting p').text()).toBe('Спит. Загляни утром')
  time.value=at(28);await nextTick();expect(w.get('.cabin-room').classes()).not.toContain('sleeping');expect(w.get('.cabin-greeting p').text()).not.toBe('Спит. Загляни утром')
 }finally{w.unmount()}
})
it('trainingClock correction, rather than the phone hour, selects the evening',()=>{
 const phone=at(21),corrected=trainingClock(phone,60*60*1000,null)
 expect(corrected.correctedNowMs).toBe(at(22))
})
