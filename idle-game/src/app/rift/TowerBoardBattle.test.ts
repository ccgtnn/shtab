import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import * as meta from '../../meta'
import { applyCommand, prepareTowerBattle, simulateTowerBattle, towerBoardPlaybackScale } from '../../meta'
import { towerTestNow, towerTestState, towerTestMoves } from '../../../tools/tower-test-fixture'
import type { TowerBoardCommand } from '../sync'
import TowerBoardBattle from './TowerBoardBattle.vue'

const floor=1,day='2026-12-07'
const state=towerTestState()
const prepared=prepareTowerBattle(state,floor,day)!
const duration=simulateTowerBattle(prepared.receipt,floor)!.result.durationMs
const scale=towerBoardPlaybackScale(duration)
let hidden=false
beforeEach(()=>{
  hidden=false
  globalThis.localStorage.setItem('cs_tower_board_help','1')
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
  const wrapper=mount(TowerBoardBattle,{props:{floor,day,prepared,submit}})
  return {wrapper,submit}
}

it('pauses when hidden and sends once at the end of active playback',async()=>{
  const {wrapper,submit}=screen()
  vi.advanceTimersByTime(400)
  await nextTick()
  expect(wrapper.get('.rift-clock').text()).toBe('0,4 с')
  visibility(true)
  await nextTick()
  vi.advanceTimersByTime(duration/scale+1000)
  expect(wrapper.get('.rift-clock').text()).toBe('0,4 с')
  expect(submit).not.toHaveBeenCalled()
  visibility(false)
  vi.advanceTimersByTime(duration/scale+100)
  await flushPromises()
  expect(submit).toHaveBeenCalledExactlyOnceWith({type:'tower-battle',floor,moves:[]},day)
  expect(wrapper.text()).toContain('Победа')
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

it('locks the board before the final tick and saves without another move',async()=>{
  const {wrapper,submit}=screen()
  const tick=meta.economyConfig.battle.tickMs
  vi.advanceTimersByTime((duration-tick)/scale+40)
  await nextTick()
  expect(wrapper.get('[role="status"]').text()).toBe('Бой завершается')
  expect(wrapper.findAll('.rift-tile').every(tile=>tile.attributes('disabled')!==undefined)).toBe(true)
  expect(submit).not.toHaveBeenCalled()
  vi.advanceTimersByTime(tick/scale)
  await flushPromises()
  expect(submit).toHaveBeenCalledExactlyOnceWith({type:'tower-battle',floor,moves:[]},day)
  wrapper.unmount()
})

it('keeps the opening playback scale when energy shortens the fight',async()=>{
  const original=meta.simulateTowerBattle
  vi.spyOn(meta,'simulateTowerBattle').mockImplementation((receipt,floor,moves,config)=>{
    const battle=original(receipt,floor,moves,config)!
    return {...battle,result:{...battle.result,durationMs:moves?.length?5200:9500}}
  })
  const {wrapper,submit}=screen()
  const [move]=towerTestMoves(floor,1)
  const tiles=wrapper.findAll('.rift-tile')
  await tiles[move!.from]!.trigger('click')
  await tiles[move!.to]!.trigger('click')
  expect(wrapper.get('.rift-meters label').text()).toContain('3/50')
  vi.advanceTimersByTime(32_800)
  expect(submit).not.toHaveBeenCalled()
  vi.advanceTimersByTime(80)
  await flushPromises()
  expect(wrapper.get('.rift-clock').text()).toBe('32,8 с')
  expect(submit).toHaveBeenCalledExactlyOnceWith({type:'tower-battle',floor,moves:[move]},day)
  wrapper.unmount()
})

it('holds damage and ult cues for 700 ms and 1000 ms of active screen time',async()=>{
  const initial=simulateTowerBattle(prepared.receipt,floor)!
  vi.spyOn(meta,'simulateTowerBattle').mockReturnValue({...initial,result:{...initial.result,durationMs:5200,events:[
    {type:'damage',targetId:prepared.receipt.teamB[0]!.id,tMs:100,amount:20},
    {type:'ult',sourceId:prepared.receipt.teamA[0]!.id,tMs:100},
  ]}})
  const {wrapper}=screen()
  vi.advanceTimersByTime(1000)
  await nextTick()
  expect(wrapper.find('.rift-hit.damage').exists()).toBe(true)
  expect(wrapper.find('.rift-hit.ult').exists()).toBe(true)
  visibility(true)
  vi.advanceTimersByTime(2000)
  await nextTick()
  expect(wrapper.findAll('.rift-hit')).toHaveLength(2)
  visibility(false)
  vi.advanceTimersByTime(680)
  await nextTick()
  expect(wrapper.findAll('.rift-hit')).toHaveLength(2)
  vi.advanceTimersByTime(40)
  await nextTick()
  expect(wrapper.find('.rift-hit.damage').exists()).toBe(false)
  expect(wrapper.find('.rift-hit.ult').exists()).toBe(true)
  vi.advanceTimersByTime(280)
  await nextTick()
  expect(wrapper.find('.rift-hit.ult').exists()).toBe(false)
  wrapper.unmount()
})

it('shows the new skill labels, heat and exile opacity in the live tower battle',async()=>{
 const simulation=simulateTowerBattle(prepared.receipt,floor,[])!
 const ally=prepared.receipt.teamA[0]!.id,enemy=prepared.receipt.teamB[0]!.id
 vi.spyOn(meta,'simulateTowerBattle').mockReturnValue({...simulation,result:{...simulation.result,events:[
  {tMs:0,type:'status-add',targetId:ally,status:'phoenix',stacks:1},
  {tMs:0,type:'status-add',targetId:ally,status:'heat',stacks:3},
  {tMs:0,type:'status-add',targetId:enemy,status:'exile',stacks:1},
 ]}})
 const {wrapper}=screen()
 vi.advanceTimersByTime(40);await nextTick()
 expect(wrapper.text()).toContain('Феникс')
 expect(wrapper.text()).toContain('За дверью')
 expect(wrapper.get('[title="heat"]').text()).toBe('♨ Жар3')
 expect(wrapper.find('.rift-unit.exiled').exists()).toBe(true)
 wrapper.unmount()
})


it('places an independent bomb countdown on the tower portrait',async()=>{
 const simulation=simulateTowerBattle(prepared.receipt,floor,[])!
 const ally=prepared.receipt.teamA[0]!.id
 vi.spyOn(meta,'simulateTowerBattle').mockReturnValue({...simulation,result:{...simulation.result,events:[
  {tMs:0,type:'status-add',targetId:ally,status:'bomb:1',stacks:1,expiresAtMs:3000},
  {tMs:100,type:'status-remove',targetId:ally,status:'bomb:1'},
 ]}})
 const {wrapper}=screen()
 vi.advanceTimersByTime(40);await nextTick()
 expect(wrapper.get('.rift-face .bomb-timers').text()).toBe('Бомба 3с')
 vi.advanceTimersByTime(1000);await nextTick()
 expect(wrapper.find('.bomb-timers').exists()).toBe(false)
 wrapper.unmount()
})
