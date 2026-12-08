import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState } from '../../meta'
import type { GameFeed } from '../../infra'
import SafeView from './SafeView.vue'
const night=(day:string)=>({day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false})
const feed:GameFeed={today:night('2026-12-08'),yesterday:night('2026-12-07'),server_now_ms:0,settings:{target_bedtime:'23:00',target_wake:'09:00'}}
it('renders empty/no feed, accepts the exact remainder under 100 and guards double clicks',async()=>{
 const state=createInitialState(1,0);state.balances.crystals=73
 let finish!:(ok:boolean)=>void
 const dispatch=vi.fn(()=>new Promise<boolean>(resolve=>{finish=resolve}))
 const w=mount(SafeView,{props:{state,feed:null,busy:false,dispatch}})
 expect(w.text()).toContain('Нужна связь со Штабом');expect(w.find('input').exists()).toBe(false)
 await w.setProps({feed});expect(w.text()).toContain('Ставка 4% в неделю');expect(w.text()).toContain('Сон за сегодня ещё не записан')
 await w.findAll('button').find(b=>b.text()==='Максимум')!.trigger('click')
 const button=w.findAll('button').find(b=>b.text()==='Положить 73')!
 await button.trigger('click');await button.trigger('click')
 expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'safe-deposit',amount:73,expectedPrincipal:0})
 finish(true);await flushPromises();w.unmount()
})
it('shows principal, accrued crystals, days left, ready payout and withdrawal confirmation',async()=>{
 const state=createInitialState(42,0);state.safe={principal:3000,rate:7,accrued:149800,ready:450,weekStart:'2026-12-04',lastDay:'2026-12-08',lastNight:'2026-12-07'}
 const dispatch=vi.fn(async()=>true),w=mount(SafeView,{props:{state,feed,busy:false,dispatch}})
 expect(w.text()).toContain('Вклад: 3 000 из 3 000');expect(w.text()).toContain('Начислено за неделю: 214');expect(w.text()).toContain('Выплата через 3 дн.')
 expect(w.text()).toContain('Отбой до 23:00, подъём до 9:00')
 await w.findAll('button').find(b=>b.text()==='Забрать 450')!.trigger('click');await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'safe-collect',expectedReady:450})
 await w.findAll('button').find(b=>b.text()==='Снять вклад')!.trigger('click')
 expect(w.text()).toContain('Вернётся 3 000. Начисленные 214 сгорят. Ставка останется')
 await w.findAll('button').find(b=>b.text()==='Снять')!.trigger('click');expect(dispatch).toHaveBeenCalledWith({type:'safe-withdraw',expectedPrincipal:3000});w.unmount()
})
