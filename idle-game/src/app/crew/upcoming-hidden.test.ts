import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { economyConfig,createInitialState,heroDefinition,validWishlist,applyCommand,drawSummon,heroCatalog,upcomingHeroes } from '../../meta'
import CrewView from './CrewView.vue'
import SsrPicker from './SsrPicker.vue'
import SummonView from '../summon/SummonView.vue'
import { loadCabinsScreen } from '../../meta'
const CabinsView=(await loadCabinsScreen()).default
import { artUrl } from '../ship/layout'
it('releases all twelve SSR into pulls, wishes, chest/token choices, galleries and cabins',async()=>{
 const ordinary=heroCatalog.filter(hero=>hero.faction!=='beyond')
 expect(ordinary).toHaveLength(40);expect(upcomingHeroes).toEqual([])
 expect(economyConfig.heroes.catalog).toBe(heroCatalog)
 const state=createInitialState(42,0)
 for(const hero of ordinary.slice(28))state.heroes[hero.id]={level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const dispatch=vi.fn(async()=>true)
 const crew=mount(CrewView,{props:{state,busy:false,dispatch}})
 await crew.findAll('.gallery-tabs button')[1]!.trigger('click')
 const cabins=mount(CabinsView,{props:{cabins:state.cabins,heroes:ordinary.map(hero=>({...hero,owned:!!state.heroes[hero.id]})),artUrl,phase:'day',nightDay:'2026-12-08',busy:false,dispatch}}),picker=mount(SsrPicker,{props:{state,busy:false}}),summon=mount(SummonView,{props:{state,busy:false,dispatch}})
 const draws=new Set(Array.from({length:2000},(_,i)=>drawSummon({rng:i+1,pity:economyConfig.summon.pityLimit-1},[]).hero.id))
 state.chest.points=60;state.inventory['ssr-token']=1
 for(const hero of ordinary.slice(28)){
  expect(heroDefinition(hero.id)?.rarity).toBe('SSR');expect(validWishlist([hero.id])).toBe(true)
  expect(draws.has(hero.id),hero.id).toBe(true)
  const unowned=createInitialState(42,0);unowned.chest.points=60;unowned.inventory['ssr-token']=1
  const chest=applyCommand(unowned,{type:'claim-chest',heroId:hero.id},0),token=applyCommand(unowned,{type:'open-item',itemId:'ssr-token',heroId:hero.id},0)
  expect(chest.ok&&chest.value.state.heroes[hero.id]?.stars).toBe(1)
  expect(token.ok&&token.value.state.heroes[hero.id]?.stars).toBe(1)
  for(const wrapper of [crew,cabins,picker,summon])expect(wrapper.text()).toContain(hero.name)
 }
 for(const wrapper of [crew,cabins,picker,summon])wrapper.unmount()
 expect(dispatch).not.toHaveBeenCalled()
})
