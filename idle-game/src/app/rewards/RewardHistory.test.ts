import { expect,it } from 'vitest'
import { mount } from '@vue/test-utils'
import { zeroAmounts, type RewardLogEntry } from '../../meta'
import { historyDays, rewardTitle } from './reward-history'
import RewardHistory from './RewardHistory.vue'
const entry=(day:string,source:string,crystals=10):RewardLogEntry=>({day,source,count:1,lastAtMs:1796817600000,amounts:{...zeroAmounts(),crystals},items:[]})
it('filters life/game, totals crystals per day and displays yesterday facts',async()=>{
 const log=[entry('2026-12-09','pushups',35),{...entry('2026-12-09','barbell',412),factDay:'2026-12-08'},entry('2026-12-09','campaign',20),entry('2026-12-08','safe-interest',10)]
 expect(historyDays(log,'life')[0]?.crystals).toBe(447)
 expect(historyDays(log,'game')[0]?.crystals).toBe(20)
 const w=mount(RewardHistory,{props:{log,today:'2026-12-09'}})
 expect(w.text()).toContain('за вчера')
 expect(w.text()).toContain('Сегодня')
 expect(w.text()).toContain('Вчера')
 await w.findAll('button').find(button=>button.text()==='Жизнь')!.trigger('click')
 expect(w.text()).not.toContain('Бои кампании')
 expect(w.find('.reward-day header strong').text()).toBe('447')
 await w.findAll('button').find(button=>button.text()==='Игра')!.trigger('click')
 expect(w.text()).toContain('Бои кампании')
 expect(w.text()).not.toContain('Отжимания');w.unmount()
})
it('shows seven days then more, and handles unknown sources and empty history',async()=>{
 const log=Array.from({length:10},(_,i)=>entry('2026-12-'+String(i+1).padStart(2,'0'),'new-source'))
 const w=mount(RewardHistory,{props:{log,today:'2026-12-10'}})
 expect(w.findAll('.reward-day')).toHaveLength(7)
 expect(rewardTitle('new-source')).toBe('Другое')
 await w.findAll('button').find(button=>button.text()==='Показать ещё')!.trigger('click')
 expect(w.findAll('.reward-day')).toHaveLength(10)
 await w.setProps({log:[]})
 expect(w.text()).toContain('Здесь появятся твои награды')
 expect(w.text()).toContain('Хранится 30 дней');w.unmount()
})
