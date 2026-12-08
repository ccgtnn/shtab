import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { economyConfig,createInitialState,heroDefinition,validWishlist,applyCommand,enemyTeam,drawSummon,heroCatalog,upcomingHeroes } from '../../meta'
import CrewView from './CrewView.vue'
import SsrPicker from './SsrPicker.vue'
import SummonView from '../summon/SummonView.vue'
import CabinsView from '../cabins/CabinsView.vue'
import { greetings } from '../cabins/greetings'
it('keeps all twelve upcoming SSR out of production data, pulls, wishes, chest/token choices, galleries, cabins and enemies',async()=>{
 expect(heroCatalog).toHaveLength(28);expect(upcomingHeroes).toHaveLength(12)
 expect(upcomingHeroes.every(hero=>hero.rarity==='SSR')).toBe(true)
 expect(economyConfig.heroes.catalog).toBe(heroCatalog)
 const state=createInitialState(42,0),dispatch=vi.fn(async()=>true)
 const crew=mount(CrewView,{props:{state,busy:false,dispatch}})
 await crew.findAll('.gallery-tabs button')[1]!.trigger('click')
 const cabins=mount(CabinsView,{props:{state}}),picker=mount(SsrPicker,{props:{state,busy:false}}),summon=mount(SummonView,{props:{state,busy:false,dispatch}})
 const draws=Array.from({length:100},(_,i)=>drawSummon({rng:i+1,pity:29},[]).hero.id)
 state.chest.points=60;state.inventory['ssr-token']=1
 for(const hero of upcomingHeroes){
  expect(greetings[hero.id],hero.id).toBeTruthy()
  expect(heroDefinition(hero.id)).toBeUndefined();expect(validWishlist([hero.id])).toBe(false)
  expect(draws).not.toContain(hero.id)
  expect(applyCommand(state,{type:'claim-chest',heroId:hero.id},0).ok).toBe(false)
  expect(applyCommand(state,{type:'open-item',itemId:'ssr-token',heroId:hero.id},0).ok).toBe(false)
  for(const wrapper of [crew,cabins,picker,summon]){expect(wrapper.text()).not.toContain(hero.name);expect(wrapper.find('[data-hero-id="'+hero.id+'"]').exists()).toBe(false);expect(wrapper.find('[data-hero="'+hero.id+'"]').exists()).toBe(false)}
 }
 const original={...economyConfig,heroes:{...economyConfig.heroes,catalog:heroCatalog.slice(0,24)},campaign:{...economyConfig.campaign,enemyCatalogIds:undefined}}
 for(const [chapter,stage] of [[1,1],[10,20],[20,20],[40,13],[100,20]])expect(enemyTeam(chapter!,stage!)).toEqual(enemyTeam(chapter!,stage!,original))
 for(const wrapper of [crew,cabins,picker,summon])wrapper.unmount()
 expect(dispatch).not.toHaveBeenCalled()
})
