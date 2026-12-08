import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import BombTimers from './BombTimers.vue'
import BattleStatuses from './BattleStatuses.vue'
it('shows independent countdowns, including a paused expiry, and removes detonated bombs',async()=>{
 const wrapper=mount(BombTimers,{props:{statuses:{'bomb:1':1,'bomb:2':1,illusion:1},expires:{'bomb:1':3100,'bomb:2':4100},nowMs:100}})
 expect(wrapper.text()).toBe('Бомба 3сБомба 4с')
 await wrapper.setProps({nowMs:1100,expires:{'bomb:1':4100,'bomb:2':5100}})
 expect(wrapper.text()).toBe('Бомба 3сБомба 4с')
 await wrapper.setProps({statuses:{'bomb:2':1},nowMs:4100})
 expect(wrapper.text()).toBe('Бомба 1с')
 await wrapper.setProps({statuses:{}});expect(wrapper.find('.bomb-timers').exists()).toBe(false)
 wrapper.unmount()
})
it('names illusion, dodge and rewind, while leaving bomb labels on the portrait',async()=>{
 const wrapper=mount(BattleStatuses,{props:{statuses:{illusion:1,evasion:1,rewind:1,'bomb:1':1},expires:{rewind:600},nowMs:0}})
 expect(wrapper.text()).toBe('ИллюзияУклонениеОтмотка')
 await wrapper.setProps({nowMs:600});expect(wrapper.text()).toBe('ИллюзияУклонение')
 wrapper.unmount()
})
