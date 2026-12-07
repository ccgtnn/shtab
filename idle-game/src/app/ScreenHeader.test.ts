import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import ScreenHeader from './ScreenHeader.vue'
it('renders accessible back arrow and emits the existing route callback',async()=>{
 const w=mount(ScreenHeader,{props:{title:'Кампания'}})
 expect(w.get('h2').text()).toBe('Кампания')
 expect(w.get('button').attributes('aria-label')).toBe('Назад')
 expect(w.get('button').text()).toBe('←')
 await w.get('button').trigger('click')
 expect(w.emitted('back')).toHaveLength(1)
 await w.setProps({disabled:true})
 expect(w.get('button').attributes('disabled')).toBeDefined()
 await w.get('button').trigger('click')
 expect(w.emitted('back')).toHaveLength(1)
 w.unmount()
})
it('does not leave an active round until explicitly confirmed',async()=>{
 const w=mount(ScreenHeader,{props:{title:'Мемори',confirmExit:true}})
 await w.get('.screen-back').trigger('click')
 expect(w.find('[role=alertdialog]').exists()).toBe(true)
 expect(w.emitted('back')).toBeUndefined()
 await w.findAll('button').find(b=>b.text()==='Продолжить')!.trigger('click')
 expect(w.find('[role=alertdialog]').exists()).toBe(false)
 expect(w.emitted('back')).toBeUndefined()
 await w.get('.screen-back').trigger('click')
 await w.findAll('button').find(b=>b.text()==='Выйти')!.trigger('click')
 expect(w.emitted('back')).toHaveLength(1)
 w.unmount()
})
