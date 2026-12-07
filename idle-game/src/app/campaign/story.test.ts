import { flushPromises,mount } from '@vue/test-utils'
import { afterEach,expect,it,vi } from 'vitest'
import { chapterStory,createInitialState,storyUnlocked } from '../../meta'
import { towerTestState } from '../../../tools/tower-test-fixture'
import CampaignView from './CampaignView.vue'
import CaptainsJournal from './CaptainsJournal.vue'
import StoryOverlay from './StoryOverlay.vue'
import SandboxPanel from '../SandboxPanel.vue'
import { createStorySession } from './story-session'

const global={stubs:{teleport:true}}
const named=(wrapper:{findAll:(selector:string)=>{text:()=>string;trigger:(event:string)=>Promise<unknown>}[]},text:string)=>
  wrapper.findAll('button').find(button=>button.text()===text)!
const session=(chapter:number)=>createStorySession('test',false,chapter,{getItem:()=>null,setItem:()=>{}})
const boss=(chapter:number)=>chapterStory(chapter).find(scene=>scene.kind==='boss')!
afterEach(()=>vi.useRealTimers())

it('keeps earlier chapters quiet for existing progress and isolates owner and sandbox marks',()=>{
  const data=new Map<string,string>()
  const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
  const production=createStorySession('alice',false,12,storage)
  expect(chapterStory(11).every(production.has)).toBe(true)
  expect(chapterStory(12).some(production.has)).toBe(false)
  production.mark(boss(12))
  expect(createStorySession('alice',false,12,storage).has(boss(12))).toBe(true)
  expect(createStorySession('alice',true,12,storage).has(boss(12))).toBe(false)
  expect(createStorySession('bob',false,12,storage).has(boss(12))).toBe(false)
})

it('reveals first, starts only once, and supports explicit skip',async()=>{
  vi.useFakeTimers()
  const wrapper=mount(StoryOverlay,{props:{scene:boss(12),intro:true},global})
  await wrapper.get('img').trigger('load')
  expect(wrapper.get('.description').text()).toBe('')
  await wrapper.get('.story-tap').trigger('click')
  expect(wrapper.get('.description').text()).toBe(boss(12).text)
  expect(wrapper.emitted('done')).toBeUndefined()
  await wrapper.get('.story-tap').trigger('click')
  await wrapper.get('.story-tap').trigger('click')
  expect(wrapper.emitted('done')).toHaveLength(1)
  wrapper.unmount()
  const skip=mount(StoryOverlay,{props:{scene:boss(1),intro:true},global})
  await skip.get('.story-skip').trigger('click')
  expect(skip.emitted('done')).toHaveLength(1)
  skip.unmount()
})

it.each(['error','timeout'])('shows full text and allows play after art %s',async(failure)=>{
  vi.useFakeTimers()
  const wrapper=mount(StoryOverlay,{props:{scene:boss(13),intro:true},global})
  if(failure==='error')await wrapper.get('img').trigger('error')
  else {vi.advanceTimersByTime(3000);await wrapper.vm.$nextTick()}
  expect(wrapper.find('.story-art').exists()).toBe(false)
  expect(wrapper.get('.story-copy p').text()).toBe(boss(13).text)
  await named(wrapper,'В бой').trigger('click')
  expect(wrapper.emitted('done')).toHaveLength(1)
  wrapper.unmount()
})

it('shows the current arrival and first boss once, then goes straight to battle on retry',async()=>{
  const state=towerTestState()
  state.campaign={chapter:12,stage:20}
  const story=session(12),dispatch=vi.fn(async()=>true)
  const wrapper=mount(CampaignView,{props:{state,story,dispatch,busy:false,day:'2026-12-07'},global})
  expect(wrapper.get('.story-copy h2').text()).toContain('Эйры')
  await named(wrapper,'Далее').trigger('click')
  await named(wrapper,'В бой').trigger('click')
  expect(wrapper.get('.story-copy h2').text()).toContain('Штормовой змей')
  expect(dispatch).not.toHaveBeenCalled()
  await wrapper.get('.story-skip').trigger('click')
  await flushPromises()
  expect(dispatch).toHaveBeenCalledTimes(1)
  expect(story.has(boss(12))).toBe(true)
  await named(wrapper,'В бой').trigger('click')
  expect(wrapper.find('.story-overlay').exists()).toBe(false)
  expect(dispatch).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})

it('opens no locked journal art or spoilers and reveals a shown boss before victory',async()=>{
  const story=session(11)
  const wrapper=mount(CaptainsJournal,{props:{chapter:11,session:story},global})
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Парящие сады Эйры')
  expect(wrapper.text()).not.toContain(boss(12).text)
  expect(storyUnlocked(boss(11),11,false)).toBe(false)
  expect(storyUnlocked(boss(11),12,false)).toBe(true)
  story.mark(boss(11))
  await wrapper.vm.$nextTick()
  const chapter=wrapper.findAll('.journal-chapter')[10]!
  await named(chapter,'Речь босса').trigger('click')
  expect(wrapper.get('.story-art').attributes('src')).toContain('boss-crystal-colossus')
  wrapper.unmount()
})

it('lets sandbox request any boss preview without dispatching or changing a save',async()=>{
  const state=createInitialState(1,0)
  const dispatch=vi.fn(async()=>true)
  const wrapper=mount(SandboxPanel,{props:{dispatch}})
  await wrapper.get('.sandbox-launcher').trigger('click')
  await wrapper.findAll('select')[1]!.setValue('20')
  await named(wrapper,'Показать появление босса').trigger('click')
  expect(wrapper.emitted('boss')).toEqual([[20]])
  expect(dispatch).not.toHaveBeenCalled()
  expect(state.campaign).toEqual({chapter:1,stage:1})
  wrapper.unmount()
})
