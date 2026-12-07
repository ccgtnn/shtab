import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { createInitialState } from '../../meta'
import ChestHistory from './ChestHistory.vue'
it('groups newest days first and shows credited points, chosen heroine and totals',async()=>{
 const state=createInitialState(1,0)
 state.chest.log={'2026-12-06':['barbell'],'2026-12-07':['ideal_sleep','main_task']}
 state.chest.history=[{kind:'open',day:'2026-12-07',heroId:'lyra',points:60}]
 const w=mount(ChestHistory,{props:{state}})
 expect(w.findAll('h3').map(e=>e.text())).toEqual(['07.12','06.12'])
 expect(w.text()).toContain('06.12 · Штанга +2')
 expect(w.text()).toContain('Открыт сундук −60 · Выбрана: Лира')
 expect(w.text()).toContain('Всего начислено 5 · Открыто сундуков 1')
 await w.get('[aria-label="Закрыть историю"]').trigger('click')
 await w.get('.chest-backdrop').trigger('click')
 expect(w.emitted('close')).toHaveLength(2)
})
