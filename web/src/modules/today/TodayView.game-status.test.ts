import { mount,flushPromises } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { gameStatusRepository,todayRepository,type GameStatus } from '@/api'
import TodayView from './TodayView.vue'
import GameStatusCard from './components/GameStatusCard.vue'
import { mockToday,viewOptions } from './testing/harness'
vi.mock('@/api',async original=>{
  const actual=await original<typeof import('@/api')>()
  return {...actual,authRepository:{session:vi.fn()},todayRepository:{load:vi.fn(),compare:vi.fn(),runningTasks:vi.fn().mockResolvedValue([])},writeService:{submit:vi.fn(),flush:vi.fn()},gameStatusRepository:{load:vi.fn()}}
})
const status:GameStatus={has_save:true,zones:[{zone:'morning',state:'done'},{zone:'day',state:'ready'},{zone:'evening',state:'upcoming'}],unclaimed_count:0,afk_percent:50}
it('no save renders a single invitation and game link',()=>{
  const w=mount(GameStatusCard,{props:{status:{...status,has_save:false}}})
  expect(w.text()).toBe('Начни игру 🚀')
  expect(w.get('a').attributes('href')).toBe('/shtab/idle-game/')
  w.unmount()
})
it('renders claimed and outstanding rewards, hides null AFK and distinguishes zones',async()=>{
  const w=mount(GameStatusCard,{props:{status}})
  expect(w.text()).toContain('Награды забраны ✓')
  expect(w.text()).toContain('AFK 50%')
  expect(w.findAll('.game-status-dot').map(dot=>dot.classes()[1])).toEqual(['done','ready','upcoming'])
  await w.setProps({status:{...status,unclaimed_count:3,afk_percent:null,zones:[{zone:'morning',state:'missed'},...status.zones.slice(1)]}})
  expect(w.text()).toContain('Награды Штаба: 3 не забраны')
  expect(w.text()).not.toContain('AFK')
  expect(w.get('.game-status-dot').classes()).toContain('missed')
  w.unmount()
})
it('loads status with Today, places it above rings and hides on refresh failure',async()=>{
  mockToday()
  vi.mocked(gameStatusRepository.load).mockResolvedValueOnce(status).mockRejectedValueOnce(new Error('RPC error'))
  const w=mount(TodayView,viewOptions)
  await flushPromises()
  expect(gameStatusRepository.load).toHaveBeenCalledWith('fictional-user')
  expect(w.get('.game-status-card').element.nextElementSibling?.classList.contains('rings-panel')).toBe(true)
  await w.vm.$nextTick()
  // Date navigation uses the same load path as refresh after writes and reconnect.
  const calls=vi.mocked(todayRepository.load).mock.calls.length
  await w.getComponent({name:'DateSelector'}).vm.$emit('select','2025-01-07')
  await flushPromises()
  expect(todayRepository.load).toHaveBeenCalledTimes(calls+1)
  expect(gameStatusRepository.load).toHaveBeenCalledTimes(2)
  expect(w.find('.game-status-card').exists()).toBe(false)
  expect(w.find('.rings-panel').exists()).toBe(true)
  expect(w.find('[role="alert"]').exists()).toBe(false)
  w.unmount()
})
