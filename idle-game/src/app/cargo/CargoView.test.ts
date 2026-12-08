import { mount,flushPromises } from '@vue/test-utils'
import { h,nextTick,shallowRef } from 'vue'
import { expect,it,vi } from 'vitest'
import { applyCommand,createInitialState,grantItems,type Command,type SaveState } from '../../meta'
import CargoView from './CargoView.vue'
function fixture(initial:SaveState) {
 const state=shallowRef(initial)
 const dispatch=vi.fn(async(command:Command)=>{
  const result=applyCommand(state.value,command,0)
  if(!result.ok)return false
  state.value=result.value.state
  await nextTick()
  return true
 })
 const back=vi.fn()
 const wrapper=mount({setup:()=>()=>h(CargoView,{state:state.value,busy:false,dispatch,onBack:back})})
 return {wrapper,state,dispatch,back}
}
it('opens the update gift, reveals rewards and returns with the shared header',async()=>{
 const {wrapper,state,dispatch,back}=fixture(createInitialState(42,0))
 await wrapper.get('.cargo-item').trigger('click')
 expect(wrapper.get('[role="dialog"]').text()).toContain('Подарки')
 await wrapper.findAll('button').find(button=>button.text()==='Открыть')!.trigger('click')
 await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'open-item',itemId:'gift',count:1})
 expect(wrapper.get('[aria-label="Награды"]').text()).toContain('Кристаллы +300')
 expect(wrapper.get('[aria-label="Награды"]').text()).toContain('Билет призыва ×1')
 expect(state.value.inventory).toEqual({ticket:1})
 await wrapper.findAll('button').find(button=>button.text()==='Готово')!.trigger('click')
 await wrapper.get('.screen-back').trigger('click')
 expect(back).toHaveBeenCalledOnce()
 wrapper.unmount()
})
it('opens all tickets in one normal command and shows an empty cargo',async()=>{
 const initial=createInitialState(42,0)
 initial.inventory={};initial.inventoryGifts={}
 grantItems(initial,[{itemId:'ticket',count:3}])
 const {wrapper,state,dispatch}=fixture(initial)
 await wrapper.get('.cargo-item').trigger('click')
 await wrapper.findAll('button').find(button=>button.text()==='Открыть все')!.trigger('click')
 await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'open-item',itemId:'ticket',count:3})
 expect(state.value.freeSummons).toBe(3)
 await wrapper.findAll('button').find(button=>button.text()==='Готово')!.trigger('click')
 expect(wrapper.text()).toContain('В Трюме пока пусто.')
 wrapper.unmount()
})
it('shares the SSR picker, protects max stars and keeps a token until a choice',async()=>{
 const initial=createInitialState(42,0)
 initial.inventory={};initial.inventoryGifts={}
 grantItems(initial,[{itemId:'ssr-token',count:1}])
 initial.heroes.lyra={level:1,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const {wrapper,state,dispatch}=fixture(initial)
 await wrapper.get('.cargo-item').trigger('click')
 await wrapper.findAll('button').find(button=>button.text()==='Открыть')!.trigger('click')
 expect(state.value.inventory['ssr-token']).toBe(1)
 expect(wrapper.get('[data-hero-id="lyra"]').attributes('disabled')).toBeDefined()
 await wrapper.get('[data-hero-id="lyra"]').trigger('click')
 expect(dispatch).not.toHaveBeenCalled()
 await wrapper.get('[data-hero-id="nox"]').trigger('click')
 await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'open-item',itemId:'ssr-token',count:1,heroId:'nox'})
 expect(state.value.heroes.nox?.stars).toBe(1)
 wrapper.unmount()
})

it('combines gift IDs into one tile and groups identical contents regardless of item-key order',async()=>{
 const initial=createInitialState(42,0)
 initial.inventory={};initial.inventoryGifts={}
 const resources={credits:10,heroXp:0,essence:0,crystals:0}
 grantItems(initial,[
  {itemId:'gift',count:2,rewards:{resources,items:{ticket:1,'capsule-8':1},equipment:[]}},
  {itemId:'gift',count:3,rewards:{resources,items:{'capsule-8':1,ticket:1},equipment:[]}},
  {itemId:'gift',count:1,rewards:{resources:{...resources,credits:20},items:{},equipment:[{rarity:'legendary',slot:'armor',faction:'abyss'}]}},
  {itemId:'capsule-24',count:1},
 ])
 const {wrapper,state,dispatch}=fixture(initial)
 const tiles=wrapper.findAll('.cargo-item')
 expect(tiles).toHaveLength(2)
 expect(tiles[0]!.text()).toBe('Подарки×6')
 await tiles[0]!.trigger('click')
 expect(wrapper.findAll('.gift-group')).toHaveLength(2)
 expect(wrapper.findAll('.gift-group h4')[0]!.text()).toContain('×5')
 expect(wrapper.find('.gift-total [aria-label="Кредиты: 70"]').exists()).toBe(true)
 expect(wrapper.get('.gift-total').text()).toContain('Билет призыва ×5')
 expect(wrapper.get('.gift-total').text()).toContain('Легендарная · Броня · Бездна ×1')
 await wrapper.findAll('.gift-group button')[0]!.trigger('click');await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'open-item',itemId:'gift-1',count:1})
 expect(state.value.inventory['gift-1']).toBe(1)
 wrapper.unmount()
})
it('opens every gift through one command and shows one summed reward screen',async()=>{
 const initial=createInitialState(42,0)
 grantItems(initial,[{itemId:'gift',count:2,rewards:{resources:{credits:10,heroXp:0,essence:0,crystals:5},items:{'capsule-8':1},equipment:[]}}])
 const {wrapper,state,dispatch}=fixture(initial)
 await wrapper.get('.cargo-item').trigger('click')
 await wrapper.get('.gift-open-all').trigger('click');await flushPromises()
 expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'open-gifts'})
 expect(wrapper.findAll('[aria-label="Награды"]')).toHaveLength(1)
 expect(wrapper.get('[aria-label="Награды"]').text()).toContain('Кристаллы +310')
 expect(wrapper.get('[aria-label="Награды"]').text()).toContain('Кредиты +20')
 expect(state.value.inventory).toEqual({ticket:1,'capsule-8':2})
 expect(state.value.freeSummons).toBe(0)
 wrapper.unmount()
})
