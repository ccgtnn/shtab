import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,applyCommand } from '../meta'
import ScreenBackdrop from './ScreenBackdrop.vue'
import SandboxPanel from './SandboxPanel.vue'
import RiftTower from './rift/RiftTower.vue'
import SeasonCalendar from './SeasonCalendar.vue'
import CargoView from './cargo/CargoView.vue'
import BattleView from './campaign/BattleView.vue'

it('opens and closes the sandbox sheet with its launcher, backdrop and close button, preserving the controls',async()=>{
 const dispatch=vi.fn(async()=>true),setDay=vi.fn(()=>true)
 const wrapper=mount(SandboxPanel,{props:{dispatch,setDay},attachTo:document.body})
 const sheet=()=>wrapper.get('[role="dialog"]')
 expect(sheet().isVisible()).toBe(false)
 expect(wrapper.get('.sandbox-bar').text()).toContain('🧪 ПЕСОЧНИЦА — прогресс не сохраняется')
 const launcher=wrapper.get('button[aria-label="Настройки песочницы"]')
 await launcher.trigger('click')
 expect(sheet().isVisible()).toBe(true)
 expect(launcher.attributes('aria-expanded')).toBe('true')
 await wrapper.get('input[type="date"]').setValue('2026-12-18')
 expect(setDay).toHaveBeenCalledWith('2026-12-18')
 await wrapper.get('select').setValue('40')
 expect(dispatch).toHaveBeenCalledWith({type:'sandbox-chapter',chapter:40})
 expect(wrapper.text()).toContain('+100 000 всех ресурсов')
 expect(wrapper.text()).toContain('+20 случайных вещей текущей главы')
 await wrapper.get('.sandbox-overlay').trigger('click')
 expect(sheet().isVisible()).toBe(false)
 await launcher.trigger('click')
 expect(wrapper.get<HTMLInputElement>('input[type="date"]').element.value).toBe('2026-12-18')
 await wrapper.get('button[aria-label="Закрыть настройки песочницы"]').trigger('click')
 expect(sheet().isVisible()).toBe(false)
 await launcher.trigger('click')
 await launcher.trigger('click')
 expect(sheet().isVisible()).toBe(false)
 wrapper.unmount()
})
it('makes the tower fight unavailable at ten victories and displays the current floor',async()=>{
 const state=createInitialState(42,0)
 state.towerFloor=27;state.towerDay='2026-12-07';state.towerWinsToday=10
 const dispatch=vi.fn(async()=>true)
 const wrapper=mount(RiftTower,{props:{state,day:'2026-12-07',busy:false,dispatch}})
 expect(wrapper.get('.floor').text()).toBe('Этаж 28')
 expect(wrapper.get('.tower-fight').text()).toBe('Завтра снова')
 expect(wrapper.get('.tower-fight').attributes('disabled')).toBeDefined()
 await wrapper.get('.tower-fight').trigger('click')
 expect(dispatch).not.toHaveBeenCalled()
 await wrapper.setProps({day:'2026-12-08'})
 expect(wrapper.get('.tower-fight').text()).toBe('Бой')
 expect(wrapper.get('.tower-fight').attributes('disabled')).toBeUndefined()
 wrapper.unmount()
})
it('renders the corresponding background only within its page',()=>{
 const state=createInitialState(42,0),dispatch=vi.fn(async()=>true)
 const tower=mount(RiftTower,{props:{state,day:'2026-12-07',busy:false,dispatch}})
 expect(tower.get('.screen-backdrop img').attributes('src')).toContain('bg-tower.webp')
 tower.unmount()
 const calendar=mount(SeasonCalendar,{props:{state,day:'2026-12-18',busy:false,dispatch}})
 expect(calendar.get('.screen-backdrop img').attributes('src')).toContain('bg-new-year.webp')
 expect(calendar.find('.advent-grid').exists()).toBe(true)
 calendar.unmount()
 const cargo=mount(CargoView,{props:{state,busy:false,dispatch}})
 expect(cargo.get('.screen-backdrop img').attributes('src')).toContain('bg-cargo.webp')
 expect(cargo.find('.cargo-grid').exists()).toBe(true)
 cargo.unmount()
})
it('renders the tower background for its battle and omits it from campaign battles',async()=>{
 const state=createInitialState(42,0)
 state.heroes.seira={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad=['seira',null,null,null,null]
 const result=applyCommand(state,{type:'battle-resolve',chapter:1,stage:1,seed:state.campaignRng},0)
 if(!result.ok||!result.value.state.lastBattle)throw Error('Battle fixture failed')
 const wrapper=mount(BattleView,{props:{state:result.value.state,receipt:result.value.state.lastBattle,tower:true,busy:false,dispatch:vi.fn(async()=>true)}})
 expect(wrapper.get('.screen-backdrop img').attributes('src')).toContain('bg-tower.webp')
 await wrapper.setProps({tower:false})
 expect(wrapper.find('.screen-backdrop').exists()).toBe(false)
 wrapper.unmount()
})
it('keeps a dark fallback until the lazy background loads',async()=>{
 const wrapper=mount(ScreenBackdrop,{props:{art:'bg-cargo'}})
 expect(wrapper.get('img').attributes('loading')).toBe('lazy')
 expect(wrapper.get('img').classes()).not.toContain('loaded')
 await wrapper.get('img').trigger('load')
 expect(wrapper.get('img').classes()).toContain('loaded')
 await wrapper.setProps({art:'bg-tower'})
 expect(wrapper.get('img').classes()).not.toContain('loaded')
 wrapper.unmount()
})
