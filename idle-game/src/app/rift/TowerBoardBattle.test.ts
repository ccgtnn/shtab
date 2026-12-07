import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { applyCommand, economyConfig, prepareTowerBattle, simulateTowerBattle } from '../../meta'
import { towerTestNow, towerTestState, towerTestMoves } from '../../../tools/tower-test-fixture'
import type { TowerBoardCommand } from '../sync'
import TowerBoardBattle from './TowerBoardBattle.vue'

const floor=1,day='2026-12-07'
const state=towerTestState()
const prepared=prepareTowerBattle(state,floor,day)!
const duration=simulateTowerBattle(prepared.receipt,floor)!.result.durationMs
const scale=economyConfig.tower.match3.boardTimeScale
let hidden=false
beforeEach(()=>{
  hidden=false
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden)
  vi.useFakeTimers({toFake:['setInterval','clearInterval','performance']})
})
afterEach(()=>{
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
function visibility(value:boolean){
  hidden=value
  document.dispatchEvent(new Event('visibilitychange'))
}
function settle(command:TowerBoardCommand){
  const result=applyCommand(state,command,towerTestNow,undefined,day)
  if(!result.ok)throw Error(result.error)
  return result.value.state
}
function screen(){
  const submit=vi.fn(async(command:TowerBoardCommand)=>settle(command))
  const wrapper=mount(TowerBoardBattle,{props:{floor,day,chapter:state.maxReachedChapter,prepared,submit}})
  return {wrapper,submit}
}

it('pauses when hidden and sends once at the end of active playback',async()=>{
  const {wrapper,submit}=screen()
  vi.advanceTimersByTime(400)
  await nextTick()
  expect(wrapper.get('.rift-clock').text()).toBe('0.2 с')
  visibility(true)
  await nextTick()
  vi.advanceTimersByTime(duration/scale+1000)
  expect(wrapper.get('.rift-clock').text()).toBe('0.2 с')
  expect(submit).not.toHaveBeenCalled()
  visibility(false)
  vi.advanceTimersByTime(duration/scale+100)
  await flushPromises()
  expect(submit).toHaveBeenCalledExactlyOnceWith({type:'tower-battle',floor,moves:[]},day)
  expect(wrapper.text()).toContain('Победа')
  expect(wrapper.text()).toContain('С поля')
  vi.advanceTimersByTime(1000)
  expect(submit).toHaveBeenCalledTimes(1)
  wrapper.unmount()
})

it('leaves without submitting when the battle screen closes early',async()=>{
  const {wrapper,submit}=screen()
  vi.advanceTimersByTime(400)
  await nextTick()
  await wrapper.get('button[aria-label="Назад"]').trigger('click')
  expect(wrapper.emitted('back')).toHaveLength(1)
  wrapper.unmount()
  vi.advanceTimersByTime(duration/scale+1000)
  expect(submit).not.toHaveBeenCalled()
})

it('submits only legal moves and retries with the same command and tick',async()=>{
  const {wrapper,submit}=screen()
  submit.mockRejectedValueOnce(new Error('offline'))
  const [move]=towerTestMoves(floor,1)
  const tiles=wrapper.findAll('.rift-tile')
  await tiles[move!.from]!.trigger('click')
  await tiles[move!.to]!.trigger('click')
  vi.advanceTimersByTime(duration/scale+1000)
  await flushPromises()
  expect(submit.mock.calls[0]?.[0]).toEqual({type:'tower-battle',floor,moves:[move]})
  const retry=wrapper.findAll('button').find(button=>button.text()==='Повторить')!
  await retry.trigger('click')
  await flushPromises()
  expect(submit.mock.calls[1]?.[0]).toBe(submit.mock.calls[0]?.[0])
  expect(wrapper.text()).toContain('Победа')
  wrapper.unmount()
})
