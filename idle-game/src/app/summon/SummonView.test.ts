import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { applyCommand,createInitialState,economyConfig } from '../../meta'
import { formatDecimal } from '../format-number'
import SummonView from './SummonView.vue'

it('disables unaffordable pulls, permits starter, switches to empty shop',async()=>{
  const state=createInitialState(42,0),dispatch=vi.fn(async()=>true)
  const w=mount(SummonView,{props:{state,busy:false,dispatch}})
  const button=(text:string)=>w.findAll('button').find(b=>b.text().startsWith(text))!
  expect(button('×1 ·').attributes('disabled')).toBeDefined()
  expect(button('×10 ·').attributes('disabled')).toBeDefined()
  expect(w.text()).toContain('Обычная SSR гарантирована через 50 призывов')
  await button('Бесплатный').trigger('click');await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'summon-starter'})
  await button('Лавка Осколков').trigger('click')
  expect(w.text()).toContain('Добавьте SSR')
  expect(w.findAll('button').some(b=>b.text().startsWith('Купить'))).toBe(false)
  w.unmount()
})
it('updates wishlist through commands and exposes only listed SSR in shop',async()=>{
  const state=createInitialState(42,0),dispatch=vi.fn(async()=>true)
  const w=mount(SummonView,{props:{state,busy:false,dispatch}})
  await w.findAll('button').find(b=>b.text()==='Лира')!.trigger('click');await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'wishlist-set',ids:['lyra']})
  await w.setProps({state:{...state,wishlist:['lyra','nox'],shards:30}})
  expect(w.findAll('button').find(b=>b.text()==='Айри')?.attributes('disabled')).toBeUndefined()
  expect(w.findAll('.wishlist-faction')).toHaveLength(4)
  expect(w.findAll('.wishlist-grid button')).toHaveLength(24)
  expect(w.get('.wishlist-selected').text()).toContain('Лира')
  await w.findAll('button').find(b=>b.text()==='Лавка Осколков')!.trigger('click')
  expect(w.findAll('button').filter(b=>b.text().startsWith('Купить'))).toHaveLength(2)
  await w.findAll('button').find(b=>b.text().startsWith('Купить'))!.trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'shard-buy',id:'lyra'})
  w.unmount()
})
it('reveals saved outcomes sequentially, skip reveals all and reload shows same results',async()=>{
  vi.useFakeTimers()
  try{
    const state=createInitialState(42,0),r=applyCommand(state,{type:'summon-starter'},0)
    if(!r.ok)throw Error(r.error)
    const w=mount(SummonView,{props:{state,busy:false,dispatch:vi.fn(async()=>true)}})
    await w.setProps({state:r.value.state})
    expect(w.findAll('.summon-result')).toHaveLength(1)
    expect(w.findAll('button').some(b=>b.text().startsWith('Бесплатный'))).toBe(false)
    await w.findAll('button').find(b=>b.text()==='Пропустить')!.trigger('click')
    expect(w.findAll('.summon-result')).toHaveLength(10)
    expect(w.text()).toContain('Новая')
    w.unmount()
    const restored=mount(SummonView,{props:{state:r.value.state,busy:false,dispatch:vi.fn(async()=>true)}})
    expect(restored.findAll('.summon-result')).toHaveLength(10)
    restored.unmount()
  }finally{vi.useRealTimers()}
})
it('honors reduced motion without waiting on reveal timers',async()=>{
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:true})))
  try{
    const state=createInitialState(42,0),r=applyCommand(state,{type:'summon-starter'},0)
    if(!r.ok)throw Error(r.error)
    const w=mount(SummonView,{props:{state,busy:false,dispatch:vi.fn(async()=>true)}})
    await w.setProps({state:r.value.state})
    expect(w.findAll('.summon-result')).toHaveLength(10)
    expect(w.findAll('button').some(b=>b.text()==='Пропустить')).toBe(false)
    w.unmount()
  }finally{vi.unstubAllGlobals()}
})
it('shows Beyond odds only after chapter 21 and never offers them in the wishlist',async()=>{
 const state=createInitialState(1,0),screen=mount(SummonView,{props:{state,busy:false,dispatch:async()=>true}})
 expect(screen.text()).not.toContain('Таинства 0,5%')
 expect(screen.text()).toContain('R '+formatDecimal((economyConfig.summon.chances.R+economyConfig.summon.chances.beyond)*100)+'%')
 await screen.setProps({state:{...state,maxReachedChapter:20}})
 expect(screen.text()).not.toContain('Таинства 0,5%')
 await screen.setProps({state:{...state,maxReachedChapter:21}})
 expect(screen.text()).toContain('Таинства 0,5%')
 expect(screen.text()).toContain('R '+formatDecimal(economyConfig.summon.chances.R*100)+'%')
 expect(screen.find('[data-hero="zovushchaya"]').exists()).toBe(false)
 screen.unmount()
})
