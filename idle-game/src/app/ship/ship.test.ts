import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { applyCommand,createInitialState,currenciesA } from '../../meta'
import { shipBands,bandClip,bandPosition,visibleBands,LIGHT_LEVEL } from './layout'
import { afkPreview } from './afk-preview'
import CompartmentSheet from './CompartmentSheet.vue'
import ShipPanel from './ShipPanel.vue'
import CurrencyBar from './CurrencyBar.vue'
it('uses the specified seven band clips and threshold',()=>{
  expect(LIGHT_LEVEL).toBe(2)
  expect(shipBands.map(b=>[b.id,b.top,b.bottom])).toEqual([
    ['bridge',11.1,23.6],['synchronizer',24.8,34.1],['armory',35.2,44.6],['cabins',45.7,55],
    ['reactor',56.2,65.5],['storage',66.7,76],['engines',77.2,86.5],
  ])
  expect(shipBands.map(b=>bandClip(b))).toEqual([
    'inset(11.1% 27.3% 76.4% 27.5%)','inset(24.8% 27.3% 65.9% 27.5%)','inset(35.2% 27.3% 55.4% 27.5%)',
    'inset(45.7% 27.3% 45% 27.5%)','inset(56.2% 27.3% 34.5% 27.5%)','inset(66.7% 27.3% 24% 27.5%)','inset(77.2% 27.3% 13.5% 27.5%)',
  ])
  const state=createInitialState(1,0)
  expect(visibleBands(state.compartments)).toEqual([])
  state.compartments.bridge=2;state.compartments.engines=35
  expect(visibleBands(state.compartments).map(b=>b.id)).toEqual(['bridge','engines'])
  expect(shipBands.every(b=>bandPosition(b).width==='45.2%')).toBe(true)
})
it('sheet displays exact next price, resource shortfall and disables upgrade',async()=>{
  const state=createInitialState(1,0);state.compartments.storage=4;state.balances.credits=10000
  const w=mount(CompartmentSheet,{props:{state,id:'storage',busy:false}})
  expect(w.text()).toContain('Уровень 4/35')
  expect(w.text()).toContain('593')
  expect(w.text()).toContain('80')
  expect(w.text()).toContain('Не хватает: эссенция: 80')
  const upgrade=w.findAll('button').find(b=>b.text()==='Улучшить')!
  expect(upgrade.attributes('disabled')).toBeDefined()
  await upgrade.trigger('click')
  expect(w.emitted('upgrade')).toBeUndefined()
  await w.setProps({state:{...state,balances:{...state.balances,essence:80}}})
  expect(upgrade.attributes('disabled')).toBeUndefined()
  await upgrade.trigger('click')
  expect(w.emitted('upgrade')).toEqual([['storage']])
  w.unmount()
})
it('tapping compartment opens sheet; upgrade dispatches existing command',async()=>{
  const state=createInitialState(1,0);state.balances.credits=400
  const dispatch=vi.fn(async()=>true)
  const w=mount(ShipPanel,{props:{state,busy:false,dispatch}})
  expect(w.findAll('.ship-lit.lit')).toHaveLength(0)
  expect(w.findAll('.ship-level-badge.muted')).toHaveLength(7)
  await w.get('button[aria-label="Мостик, уровень 1"]').trigger('click')
  await w.findAll('button').find(b=>b.text()==='Улучшить')!.trigger('click')
  await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'UPGRADE_COMPARTMENT',id:'bridge'})
  expect(w.find('[role="dialog"]').exists()).toBe(false)
  await w.setProps({state:{...state,compartments:{...state.compartments,bridge:2}}})
  expect(w.findAll('.ship-lit.lit')).toHaveLength(1)
  expect(w.findAll('.ship-level-badge.muted')).toHaveLength(6)
  expect(w.get('button[aria-label="Мостик, уровень 2"] .ship-level-badge').classes()).not.toContain('muted')
  w.unmount()
})
it('AFK preview uses settlement without mutating state',()=>{
  const state=createInitialState(1,0)
  expect(afkPreview(state,6*3600000)).toMatchObject({hours:2,cap:4,percent:50,reward:{credits:240,heroXp:160,essence:24}})
  expect(afkPreview(state,24*3600000)).toMatchObject({hours:4,cap:4,percent:100,reward:{credits:480,heroXp:320,essence:48}})
  expect(state.afkBank).toBe(0)
})

it('AFK preview matches actual credited integers with fractions, upgrades and rollback',()=>{
  const state=createInitialState(1,0)
  state.compartments.engines=17;state.compartments.storage=9
  state.pendingFractions={credits:.8,heroXp:.7,essence:.9,crystals:.1}
  state.balances={credits:100,heroXp:200,essence:300,crystals:400}
  state.lastSeenNowMs=120000
  const original=JSON.parse(JSON.stringify(state))
  for(const now of [0,1234567,3600000,86400000]){
    const preview=afkPreview(state,now),result=applyCommand(state,{type:'COLLECT_AFK'},now)
    if(!result.ok)throw Error(result.error)
    for(const currency of currenciesA)expect(preview.reward[currency]).toBe(result.value.state.balances[currency]-state.balances[currency])
  }
  expect(state).toEqual(original)
})
it('currency changes show signed deltas for 600 ms and not on initial mount',async()=>{
  vi.useFakeTimers()
  const balances=createInitialState(1,0).balances
  const w=mount(CurrencyBar,{props:{balances}})
  try{
    expect(w.findAll('.currency-delta')).toHaveLength(0)
    await w.setProps({balances:{...balances,credits:27,heroXp:18,essence:3}})
    expect(w.findAll('.currency-delta').map(x=>x.text())).toEqual(['+27','+18','+3'])
    vi.advanceTimersByTime(600);await w.vm.$nextTick()
    expect(w.findAll('.currency-delta')).toHaveLength(0)
  }finally{w.unmount();vi.useRealTimers()}
})

it('compartment sheet previews current and next effect, omits arrow at maximum',async()=>{
  const state=createInitialState(1,0);state.compartments.bridge=18
  const w=mount(CompartmentSheet,{props:{state,id:'bridge',busy:false}})
  expect(w.text()).toContain('Кристаллы за первое прохождение: +15% → +15,88%')
  await w.setProps({state:{...state,compartments:{...state.compartments,bridge:35}}})
  expect(w.text()).toContain('Кристаллы за первое прохождение: +30%')
  expect(w.text()).not.toContain('→')
  w.unmount()
})

it('daily login button dispatches once and re-enables on the next game day',async()=>{
 const state=createInitialState(1,0),dispatch=vi.fn(async()=>true)
 const w=mount(ShipPanel,{props:{state,day:'1970-01-01',busy:false,dispatch}})
 await w.findAll('button').find(b=>b.text()==='Забрать 200 💎')!.trigger('click')
 expect(dispatch).toHaveBeenCalledWith({type:'daily-login'})
 await w.setProps({state:{...state,lastDailyLogin:'1970-01-01'}})
 expect(w.findAll('button').find(b=>b.text()==='Завтра снова')!.attributes('disabled')).toBeDefined()
 await w.setProps({day:'1970-01-02'})
 expect(w.findAll('button').find(b=>b.text()==='Забрать 200 💎')!.attributes('disabled')).toBeUndefined()
 w.unmount()
})
