import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,economyConfig } from '../../meta'
import ChosenChest from './ChosenChest.vue'
it('shows progress, only SSR options, and sends the chosen ID',async()=>{
  const state=createInitialState(42,0)
  const dispatch=vi.fn(async()=>true)
  const w=mount(ChosenChest,{props:{state,busy:false,dispatch}})
  expect(w.text()).toContain('0 / 60')
  expect(w.get('.chosen-chest').attributes('aria-label')).toBe('Сундук Избранной')
  expect(w.text()).not.toContain('Сундук Избранной')
  state.chest.points=65
  await w.setProps({state:{...state}})
  await w.findAll('button').find(b=>b.text()==='Выбрать героиню')!.trigger('click')
  expect(w.get('[role="dialog"]').text()).toContain('Выберите SSR')
  expect(w.findAll('[data-hero-id]').map(b=>b.attributes('data-hero-id')).sort()).toEqual(economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR'&&h.faction!=='beyond').map(h=>h.id).sort())
  await w.get('[data-hero-id="lyra"]').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'claim-chest',heroId:'lyra'})
  expect(w.find('[role="dialog"]').exists()).toBe(false)
  w.unmount()
})

it('disables max-star SSR without spending points; other SSR remain selectable',async()=>{
  const state=createInitialState(42,0)
  state.chest.points=60
  state.heroes.lyra={level:1,stars:economyConfig.heroes.rarityCap.SSR,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
  const dispatch=vi.fn(async()=>true)
  const w=mount(ChosenChest,{props:{state,busy:false,dispatch}})
  expect(w.get('.chosen-progress img').attributes('src')).toContain('nav-chest.webp')
  await w.findAll('button').find(b=>b.text()==='Выбрать героиню')!.trigger('click')
  const max=w.get('[data-hero-id="lyra"]')
  expect(max.attributes('disabled')).toBeDefined()
  expect(max.text()).toContain('макс. ★')
  await max.trigger('click')
  expect(dispatch).not.toHaveBeenCalled()
  const other=economyConfig.heroes.catalog.find(h=>h.rarity==='SSR'&&h.faction!=='beyond'&&h.id!=='lyra')!
  await w.get('[data-hero-id="'+other.id+'"]').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'claim-chest',heroId:other.id})
  w.unmount()
})
