import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,economyConfig } from '../../meta'
import ChosenChest from './ChosenChest.vue'
it('shows progress, only SSR options, and sends the chosen ID',async()=>{
  const state=createInitialState(42,0)
  const dispatch=vi.fn(async()=>true)
  const w=mount(ChosenChest,{props:{state,busy:false,dispatch}})
  expect(w.text()).toContain('0 / 60')
  expect(w.find('button').exists()).toBe(false)
  state.chest.points=65
  await w.setProps({state:{...state}})
  await w.get('button').trigger('click')
  expect(w.get('[role="dialog"]').text()).toContain('Выберите SSR')
  expect(w.findAll('[data-hero-id]').map(b=>b.attributes('data-hero-id')).sort()).toEqual(economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR').map(h=>h.id).sort())
  await w.get('[data-hero-id="lyra"]').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'claim-chest',heroId:'lyra'})
  expect(w.find('[role="dialog"]').exists()).toBe(false)
  w.unmount()
})
