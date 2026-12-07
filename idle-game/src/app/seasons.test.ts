import { mount,flushPromises } from '@vue/test-utils'
import { afterEach,expect,it,vi } from 'vitest'
import { dayOrdinal,DAY_MS } from '../core'
import { createInitialState,applyCommand,activeSeason } from '../meta'
import SeasonCalendar from './SeasonCalendar.vue'
import SeasonBanner from './SeasonBanner.vue'
import SeasonSnow from './SeasonSnow.vue'
import { SandboxSync } from './sandbox'
import { GameSync,type SyncView } from './sync'
afterEach(()=>vi.unstubAllGlobals())
it('calendar exposes catch-up and future states and dispatches a claim with the existing header',async()=>{
 const state=createInitialState(42,0);state.adventClaimed['2026']=[1]
 const dispatch=vi.fn(async()=>true),back=vi.fn()
 const wrapper=mount(SeasonCalendar,{props:{state,day:'2026-12-20',busy:false,dispatch,onBack:back}})
 expect(wrapper.findAll('.advent-cell')).toHaveLength(14)
 expect(wrapper.get('button[aria-label="18 декабря · получено"]').attributes('disabled')).toBeDefined()
 expect(wrapper.get('button[aria-label="21 декабря · позже"]').attributes('disabled')).toBeDefined()
 await wrapper.get('button[aria-label="19 декабря · забрать подарок"]').trigger('click')
 await flushPromises()
 expect(dispatch).toHaveBeenCalledWith({type:'claim-advent',day:2})
 expect(wrapper.text()).toContain('Подарок отправлен в Трюм')
 await wrapper.get('.screen-back').trigger('click')
 expect(back).toHaveBeenCalledOnce()
 wrapper.unmount()
})
it('banner switches between winter calendar and the week theme',async()=>{
 const wrapper=mount(SeasonBanner,{props:{day:'2026-12-18'}})
 expect(wrapper.text()).toContain('Новый год на корабле')
 expect(wrapper.get('img').attributes('src')).toContain('season-tree')
 await wrapper.get('button').trigger('click')
 expect(wrapper.emitted('calendar')).toHaveLength(1)
 await wrapper.setProps({day:'2027-01-15'})
 expect(wrapper.text()).toContain('Неделя Кузни')
 expect(wrapper.find('button').exists()).toBe(false)
 wrapper.unmount()
})
it('reduced motion disables snow and tracks preference changes without a frame loop',async()=>{
 let listener=()=>{}
 const media={matches:true,addEventListener:vi.fn((_event:string,callback:()=>void)=>{listener=callback}),removeEventListener:vi.fn()}
 vi.stubGlobal('matchMedia',vi.fn(()=>media))
 const wrapper=mount(SeasonSnow)
 expect(wrapper.find('.season-snow').exists()).toBe(false)
 media.matches=false;listener()
 await flushPromises()
 expect(wrapper.findAll('.season-snow i')).toHaveLength(16)
 media.matches=true;listener()
 await flushPromises()
 expect(wrapper.find('.season-snow').exists()).toBe(false)
 wrapper.unmount()
 expect(media.removeEventListener).toHaveBeenCalled()
})
it('normal sync derives seasonal actions from the server day even when client wall time differs',async()=>{
 const local=dayOrdinal('2026-06-01')*DAY_MS,server=dayOrdinal('2027-01-01')*DAY_MS
 const state=createInitialState(42,local)
 const blank={day:'2027-01-01',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,main_task_done:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 let view!:SyncView
 const sync=new GameSync({
  clock:{nowMs:()=>local},seed:()=>42,key:()=> '00000000-0000-4000-8000-000000000018',eventAt:()=> '2027-01-01T00:00:00.000Z',
  feed:{load:async()=>({server_now_ms:server,today:blank,yesterday:{...blank,day:'2026-12-31'}})},
  save:{load:async()=>({version:1,schemaVersion:18,state,claims:[]}),write:async payload=>payload.expected_version+1},
  cache:{load:()=>null,save:vi.fn()},
 },next=>{view=next})
 await sync.sync()
 expect(sync.dispatch({type:'daily-login'})).toBe(true)
 expect(view.state?.balances.crystals).toBe(200)
 expect(sync.dispatch({type:'claim-advent',day:14})).toBe(true)
 expect(view.state?.adventClaimed['2026']).toEqual([14])
 sync.dispose()
})
it('sandbox date affects only the in-memory copy and permits calendar, holidays and week previews',()=>{
 const original=createInitialState(42,0)
 let view!:SyncView
 const sandbox=new SandboxSync(original,next=>{view=next},()=>0)
 expect(sandbox.setDay('2026-12-18')).toBe(true)
 expect(sandbox.dispatch({type:'claim-advent',day:1})).toBe(true)
 expect(view.state?.adventClaimed['2026']).toEqual([1])
 expect(sandbox.setDay('2027-01-01')).toBe(true)
 expect(sandbox.dispatch({type:'daily-login'})).toBe(true)
 expect(view.state?.balances.crystals).toBe(200)
 expect(sandbox.setDay('2027-01-15')).toBe(true)
 expect(activeSeason(view.sandboxDay).id).toBe('forge')
 expect(sandbox.dispatch({type:'claim-advent',day:2})).toBe(false)
 expect(sandbox.setDay('2027-02-31')).toBe(false)
 expect(original.adventClaimed).toEqual({})
 expect(original.lastDailyLogin).toBeNull()
 expect(applyCommand(original,{type:'claim-advent',day:1},0,undefined,'2026-12-17').ok).toBe(false)
})
