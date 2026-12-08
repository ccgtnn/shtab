import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,safeUpgradeCost } from '../../meta'
import type { GameFeed } from '../../infra'
import SafeView from './SafeView.vue'
const night=(day:string)=>({day,sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false})
const feed:GameFeed={today:night('2026-12-08'),yesterday:night('2026-12-07'),server_now_ms:0,settings:{target_bedtime:'23:00',target_wake:'09:00'}}
it('renders empty/no feed, starts top-up at zero, accepts the exact remainder under 100 and guards double clicks',async()=>{
 const state=createInitialState(1,0);state.balances.crystals=73
 let finish!:(ok:boolean)=>void
 const dispatch=vi.fn(()=>new Promise<boolean>(resolve=>{finish=resolve}))
 const w=mount(SafeView,{props:{state,feed:null,busy:false,dispatch}})
 try{
  expect(w.text()).toContain('Нужна связь со Штабом');expect(w.find('input').exists()).toBe(false)
  await w.setProps({feed});expect(w.text()).toContain('Ставка 4% в неделю');expect(w.text()).toContain('Сон за сегодня ещё не записан')
  expect(w.get('input').element.value).toBe('0');expect(w.text()).toContain('Вклад 0 из 3 000')
  expect(w.text()).not.toContain('Начислено за неделю');expect(w.text()).not.toContain('Выплата через')
  expect(w.findAll('button').find(b=>b.text()==='Положить 0')!.attributes('disabled')).toBeDefined()
  expect(w.get('[role="meter"]').attributes('aria-valuenow')).toBe('4')
  expect(w.find('[role="meter"] i').exists()).toBe(true)
  expect(w.findComponent({name:'ScreenBackdrop'}).props('art')).toBe('bg-safe')
  await w.findAll('button').find(b=>b.text()==='Максимум')!.trigger('click')
  const button=w.findAll('button').find(b=>b.text()==='Положить 73')!
  await button.trigger('click');await button.trigger('click')
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'safe-deposit',amount:73,expectedPrincipal:0})
  finish(true);await flushPromises();expect(w.get('input').element.value).toBe('0')
 }finally{w.unmount()}
})
it('shows principal, accrued crystals, days left, ready payout right below the deposit and withdrawal at the bottom',async()=>{
 const state=createInitialState(42,0);state.safe={missed:false,level:12,principal:3000,rate:7,accrued:149800,ready:450,weekStart:'2026-12-04',lastDay:'2026-12-08',lastNight:'2026-12-07'}
 const dispatch=vi.fn(async()=>true),w=mount(SafeView,{props:{state,feed,busy:false,dispatch}})
 try{
  expect(w.text()).toContain('Вклад 3 000 из 3 840');expect(w.text()).toContain('Начислено за неделю: 214');expect(w.text()).toContain('Выплата через 3 дн.')
  expect(w.text()).toContain('Отбой до 23:00, подъём до 9:00');expect(w.text()).toContain('Вместимость 3 840 → 3 910')
  expect(w.get('.safe-deposit').element.nextElementSibling).toBe(w.get('.safe-collect').element)
  expect(w.findAll('button').at(-1)!.text()).toBe('Снять вклад')
  await w.get('.safe-collect').trigger('click');await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'safe-collect',expectedReady:450})
  await w.get('.safe-withdraw').trigger('click')
  expect(w.text()).toContain('Вернётся 3 000. Начисленные 214 сгорят. Ставка останется')
  await w.findAll('button').find(b=>b.text()==='Снять')!.trigger('click');expect(dispatch).toHaveBeenCalledWith({type:'safe-withdraw',expectedPrincipal:3000})
 }finally{w.unmount()}
})
it('marks insufficient resources red, disables a whole batch and submits an upgrade with expected level',async()=>{
 const state=createInitialState(1,0);state.safe.level=9;state.balances.credits=999;state.balances.essence=99
 const dispatch=vi.fn(async()=>true),w=mount(SafeView,{props:{state,feed,busy:false,dispatch}})
 try{
  expect(w.get('.safe-upgrade').text()).toContain('Уровень 9 из 100')
  const buttons=()=>w.findAll('.safe-upgrade-button')
  expect(buttons()).toHaveLength(2);expect(buttons().every(b=>b.attributes('disabled')!==undefined)).toBe(true)
  expect(buttons()[0]!.findAll('.safe-missing')).toHaveLength(2)
  expect(buttons()[0]!.text()).toContain('1 000');expect(buttons()[0]!.text()).toContain('100')
  const funded={...state,balances:{...state.balances,credits:1000,essence:100}}
  await w.setProps({state:funded});expect(buttons()[0]!.attributes('disabled')).toBeUndefined();expect(buttons()[1]!.attributes('disabled')).toBeDefined()
  await buttons()[0]!.trigger('click');await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'safe-upgrade',levels:1,expectedLevel:9})
  const batch=safeUpgradeCost(95,10)!
  await w.setProps({state:{...funded,safe:{...funded.safe,level:95},balances:{...funded.balances,credits:batch.credits,essence:batch.essence}}})
  await buttons()[1]!.trigger('click');await flushPromises()
  expect(dispatch).toHaveBeenCalledWith({type:'safe-upgrade',levels:10,expectedLevel:95})
 }finally{w.unmount()}
})
it('shows maximum capacity at level 100 without upgrade buttons',()=>{
 const state=createInitialState(42,0);state.safe.level=100
 const w=mount(SafeView,{props:{state,feed,busy:false,dispatch:vi.fn()}})
 try{
  expect(w.text()).toContain('Максимальный уровень');expect(w.text()).toContain('Вместимость 10 000');expect(w.text()).toContain('Вклад 0 из 10 000')
  expect(w.findAll('.safe-upgrade-button')).toHaveLength(0)
 }finally{w.unmount()}
})
it.each([
 [false,false,4,'Сон за сегодня ещё не записан'],
 [true,true,5,'Сегодня ночь вовремя: +1%'],
 [true,true,15,'Сегодня ночь вовремя. Ставка на максимуме'],
 [true,false,8,'Сегодня поздний сон. Один срыв прощается'],
 [true,false,4,'Сегодня поздний сон. Ставка уже на минимуме'],
] as const)('shows one current-night message for logged=%s good=%s rate=%s',(logged,good,rate,message)=>{
 const state=createInitialState(42,0);state.safe.rate=rate
 const w=mount(SafeView,{props:{state,feed:{...feed,today:{...feed.today,sleep_logged:logged,bed_before_target:good,wake_before_target:good}},busy:false,dispatch:vi.fn()}})
 try{expect(w.get('.safe-night').text()).toBe(message);expect(w.text()).not.toContain('Последняя учтённая ночь')}finally{w.unmount()}
})
it('explains the first forgiven late night and a second consecutive one',async()=>{
 const state=createInitialState(42,0);state.safe.rate=8
 const late={...feed,today:{...feed.today,sleep_logged:true}}
 const w=mount(SafeView,{props:{state,feed:late,busy:false,dispatch:vi.fn()}})
 try{
  expect(w.get('.safe-night').text()).toBe('Сегодня поздний сон. Один срыв прощается')
  await w.setProps({state:{...state,safe:{...state.safe,missed:true,lastNight:feed.yesterday.day}}})
  expect(w.get('.safe-night').text()).toBe('Второй поздний сон подряд. Завтра ставка снизится на 1%')
  expect(w.text()).toContain('Ночь вовремя +1%. Один срыв прощается, второй подряд −1%')
 }finally{w.unmount()}
})
