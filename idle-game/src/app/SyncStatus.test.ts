import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import SyncStatus from './SyncStatus.vue'
const base={offline:false,pending:0,busy:false,blocked:false}
it.each([
 [{},'saved','Синхронизировано'],
 [{blocked:true},'blocked','Сохранение остановлено'],
 [{busy:true,blocked:true},'busy','Синхронизация…'],
 [{pending:3,busy:true,blocked:true},'pending','Ожидает отправки (3)'],
 [{offline:true,pending:3,busy:true,blocked:true},'offline','Нет сети'],
] as const)('preserves state priority and announces it: %s',(extra,color,label)=>{
 const wrapper=mount(SyncStatus,{props:{...base,...extra}})
 expect(wrapper.get('button').classes()).toContain(color)
 expect(wrapper.get('[role="status"]').text()).toBe(label)
 expect(wrapper.find('.sync-arrows').exists()).toBe(color==='busy')
 expect(wrapper.find('.sync-pending').exists()).toBe(color==='pending')
 wrapper.unmount()
})
it('requests sync while toggling explanatory text and closes on a second click or outside pointer',async()=>{
 const wrapper=mount(SyncStatus,{props:base,attachTo:document.body})
 await wrapper.get('button').trigger('click')
 expect(wrapper.get('.sync-explanation').text()).toBe('Синхронизировано')
 await wrapper.get('button').trigger('click')
 expect(wrapper.find('.sync-explanation').exists()).toBe(false)
 await wrapper.get('button').trigger('click')
 document.body.dispatchEvent(new globalThis.Event('pointerdown',{bubbles:true}))
 await wrapper.vm.$nextTick()
 expect(wrapper.find('.sync-explanation').exists()).toBe(false)
 expect(wrapper.emitted('sync')).toHaveLength(3)
 wrapper.unmount()
})
