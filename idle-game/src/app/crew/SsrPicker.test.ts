import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState } from '../../meta'
import SsrPicker from './SsrPicker.vue'
import ChosenChest from '../ship/ChosenChest.vue'
it('offers all wave three SSR in the shared token picker and the chosen chest',async()=>{
 const state=createInitialState(42,0)
 state.chest.points=60
 const token=mount(SsrPicker,{props:{state,busy:false}})
 const chest=mount(ChosenChest,{props:{state,busy:false,dispatch:vi.fn(async()=>true)}})
 await chest.findAll('button').find(b=>b.text()==='Выбрать героиню')!.trigger('click')
 for(const id of ['ingrid','kira','ferra','snezhana']){
  expect(token.find('[data-hero-id="'+id+'"]').exists()).toBe(true)
  expect(chest.find('[data-hero-id="'+id+'"]').exists()).toBe(true)
 }
 token.unmount();chest.unmount()
})
