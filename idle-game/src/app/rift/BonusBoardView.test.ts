import { afterEach,beforeEach,expect,it,vi } from 'vitest'
import { flushPromises,mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { match3LegalMoves } from '../../engines'
import { createBonusBoard,type BonusBoardCommand } from '../../meta'
import BonusBoardView from './BonusBoardView.vue'
import Match3Board from './Match3Board.vue'

const day='2026-12-07',zone='morning',seed=42
let hidden=false
beforeEach(()=>{
  hidden=false
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden)
  vi.useFakeTimers({toFake:['setInterval','clearInterval','performance']})
})
afterEach(()=>{
  vi.useRealTimers()
  vi.restoreAllMocks()
})
function screen(){
  const submit=vi.fn(async(cmd:BonusBoardCommand)=>{
    void cmd
    return {credits:2,heroXp:0,essence:0,crystals:0,equipXp:0}
  })
  const wrapper=mount(BonusBoardView,{props:{day,zone,seed,currentDay:day,chapter:11,submit}})
  return {wrapper,submit}
}
const finish=(w:ReturnType<typeof screen>['wrapper'])=>w.findAll('button').find(b=>b.text()==='Завершить')!
it('leaving through confirmation preserves the same opening and consumes no game',async()=>{
  const {wrapper,submit}=screen()
  const initial=wrapper.findAll('.rift-tile img').map(img=>img.attributes('src'))
  const move=match3LegalMoves(createBonusBoard(seed,day,zone).board.cells)[0]!
  const tiles=wrapper.findAll('.rift-tile')
  await tiles[move.from]!.trigger('click')
  await tiles[move.to]!.trigger('click')
  await wrapper.get('.screen-back').trigger('click')
  expect(wrapper.find('[role="alertdialog"]').exists()).toBe(true)
  await wrapper.findAll('button').find(b=>b.text()==='Выйти')!.trigger('click')
  expect(wrapper.emitted('back')).toHaveLength(1)
  wrapper.unmount()
  vi.advanceTimersByTime(100_000)
  expect(submit).not.toHaveBeenCalled()
  const again=screen().wrapper
  expect(again.findAll('.rift-tile img').map(img=>img.attributes('src'))).toEqual(initial)
  again.unmount()
})
it('pauses while hidden or animating and retries early completion with the same moves',async()=>{
  const {wrapper,submit}=screen()
  vi.advanceTimersByTime(1000)
  await nextTick()
  expect(wrapper.get('.bonus-time').text()).toBe('59 с')
  hidden=true
  document.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(100_000)
  hidden=false
  document.dispatchEvent(new Event('visibilitychange'))
  // The board reports when a valid cascade begins and ends.
  wrapper.getComponent(Match3Board).vm.$emit('animation',true)
  vi.advanceTimersByTime(100_000)
  wrapper.getComponent(Match3Board).vm.$emit('animation',false)
  await nextTick()
  expect(wrapper.get('.bonus-time').text()).toBe('59 с')
  expect(submit).not.toHaveBeenCalled()
  submit.mockRejectedValueOnce(new Error('offline'))
  await finish(wrapper).trigger('click')
  await flushPromises()
  await wrapper.findAll('button').find(b=>b.text()==='Повторить')!.trigger('click')
  await flushPromises()
  expect(submit).toHaveBeenCalledTimes(2)
  expect(submit.mock.calls[0]?.[0]).toBe(submit.mock.calls[1]?.[0])
  expect(wrapper.text()).toContain('Награда за бонусную игру')
  wrapper.unmount()
})
