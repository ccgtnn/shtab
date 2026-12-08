import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { applyCommand,createInitialState,economyConfig,factionChestSchedule } from '../../meta'
import { dayOrdinal,dayFromOrdinal } from '../../core'
import SummonView from './SummonView.vue'
const event=factionChestSchedule(2026)[0]!
it('hides the third tab normally, announces prices without a buy button, then expires back to summons',async()=>{
 const state=createInitialState(42,0),w=mount(SummonView,{props:{state,busy:false,dispatch:vi.fn(async()=>true),day:'2026-12-08'}})
 expect(w.findAll('.summon-tabs[aria-label] button')).toHaveLength(2)
 expect(w.text()).toContain('R 67,5% · SR 30% · SSR 2,5%')
 await w.setProps({day:dayFromOrdinal(dayOrdinal(event.id)-7)})
 await w.findAll('button').find(b=>b.text()==='Сундуки')!.trigger('click')
 expect(w.text()).toContain('Начнётся через 7 дн.')
 for(const price of ['3 500','3 800','4 200','4 600','5 000'])expect(w.text()).toContain(price)
 expect(w.findAll('button').some(b=>b.text().startsWith('Открыть'))).toBe(false)
 expect(w.findAll('.faction-portraits img')).toHaveLength(6)
 await w.setProps({day:dayFromOrdinal(dayOrdinal(event.end)+1)})
 expect(w.text()).toContain('SSR гарантирована');expect(w.find('.faction-chests').exists()).toBe(false)
 w.unmount()
})
it('opens from a banner link, confirms the exact index, blocks double clicks, shows result and sold out',async()=>{
 let state=createInitialState(1,0);state.balances.crystals=20_000
 let release!:(ok:boolean)=>void
 const dispatch=vi.fn(async(command:Parameters<typeof applyCommand>[1])=>{
  const r=applyCommand(state,command,0,economyConfig,event.id)
  if(!r.ok)return false
  state=r.value.state;await w.setProps({state})
  return await new Promise<boolean>(resolve=>{release=resolve})
 })
 const w=mount(SummonView,{props:{state,day:event.id,initialTab:'chests',busy:false,dispatch}})
 const buy=w.findAll('button').find(b=>b.text()==='Открыть · 3 500')!
 await buy.trigger('click');expect(w.text()).toContain('Открыть сундук за 3 500 кристаллов?')
 const confirm=w.get('.chest-confirm button');await confirm.trigger('click');await confirm.trigger('click')
 expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'faction-chest-buy',eventId:event.id,index:0})
 release(true);await flushPromises();expect(w.find('[aria-label="Результат сундука"]').exists()).toBe(true)
 expect(w.text()).toContain('Куплено 1 из 5')
 await w.setProps({state:{...state,factionChest:{...state.factionChest,bought:5}}})
 expect(w.text()).toContain('Все сундуки открыты')
 await w.setProps({state:{...state,balances:{...state.balances,crystals:2800},factionChest:{...state.factionChest,bought:0}}})
 expect(w.text()).toContain('Не хватает 700')
 expect(w.findAll('button').find(b=>b.text()==='Открыть · 3 500')!.attributes('disabled')).toBeDefined()
 w.unmount()
})
