import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { emptyRelationship,dailyEvents,dialogueFor,type CabinHero,type CabinsState } from './logic'
import TrustInteraction from './TrustInteraction.vue'
import CabinRoom from './CabinRoom.vue'
import { stories } from './content/stories'
import { greetings } from './content/greetings'
const heroes:CabinHero[]=[['echo','Эхо'],['lyra','Лира'],['seira','Сэйра'],['mia','Мия']].map(([id,name])=>({id:id!,name:name!,faction:'forge',rarity:'SR',owned:true}))
const state:CabinsState={version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{echo:{...emptyRelationship(),trust:75}}}}
const event={...dailyEvents('2026-12-09',['echo'])[0]!,heroId:'echo'}
const base={state,heroId:'echo',heroes,trust:75,artUrl:(id:string)=>id+'.webp',day:event.day,busy:false,event}
it.each([true,false])('renders names/portraits and sends an id with Echo feedback for a %s answer',async correct=>{
 const dispatch=vi.fn(()=>true),owned=heroes.map(h=>h.id),dialogue=dialogueFor(event,state,owned)
 const w=mount(TrustInteraction,{props:{...base,ownedHeroes:owned,dispatch}})
 try{
  expect(w.get('[role="dialog"]').attributes('aria-label')).toBe('Чей голос?')
  expect(w.get('.voice-performer').text()).toBe('Эхо передразнивает…')
  expect(w.get('.voice-performer img').attributes('src')).toContain('hero-echo-face')
  expect(w.text()).toContain(greetings[dialogue.correct])
  expect(w.get('h3').text()).toBe('Чей это голос?')
  const buttons=w.findAll('.trust-button')
  expect(buttons).toHaveLength(3)
  for(const b of buttons){expect(b.find('img').exists()).toBe(true);expect(['Лира','Сэйра','Мия']).toContain(b.get('span').text())}
  const id=correct?dialogue.correct:dialogue.answers.find(v=>v!==dialogue.correct)!,name=heroes.find(h=>h.id===id)!.name
  await buttons.find(b=>b.text()===name)!.trigger('click')
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'dialogue',day:event.day,line:event.line,heroId:'echo',answer:id})
  expect(w.text()).toContain(correct?'Похоже? Я весь день репетировала':'Я и сама иногда путаю, где чей голос')
  expect(w.find('.spark').exists()).toBe(false)
 }finally{w.unmount()}
})
it('renders the registered story and topics and keeps unregistered rooms empty',()=>{
 const w=mount(CabinRoom,{props:{hero:heroes[0]!,heroes,cabins:state,phase:'day',artUrl:base.artUrl}})
 expect(w.text()).toContain('Отражение, которое отвернулось')
 expect(w.text()).toContain('Хочешь снять маску?')
 expect(w.find('[aria-label="Подслушать"]').exists()).toBe(false)
 expect(w.find('.cabin-hero-art').exists()).toBe(false)
 expect(w.get('.cabin-background').attributes('src')).toBe('cabin-forge.webp')
 expect(w.get('.cabin-content-spacer').classes()).toContain('cabin-content-spacer-compact')
 w.unmount()
 const empty=mount(CabinRoom,{props:{hero:heroes[1]!,cabins:state,artUrl:base.artUrl}})
 expect(empty.text()).toContain('История ещё пишется');expect(empty.text()).not.toContain('Общие темы');empty.unmount()
})

it('keeps the new topic flow, Echo reactions and clue marker',async()=>{
 const room={...emptyRelationship(),trust:75,clues:[0]}
 const current={version:5,data:{...{heroes:{},completed:[],requestAnchor:null,nyGifts:{},nyScenes:{}},heroes:{echo:room}}},topic=stories.echo!.topics[0]!
 const w=mount(TrustInteraction,{props:{...base,state:current,event:undefined,topic:0,dispatch:()=>true}})
 try{
  expect(w.text()).toContain(topic.question);expect(w.text()).not.toContain(topic.reply)
  await w.get('.trust-button').trigger('click');expect(w.text()).toContain(topic.reply)
  await w.get('.trust-button').trigger('click');expect(w.get('[aria-label="Есть подсказка"]').text()).toBe('🎧')
  await w.findAll('.trust-button')[0]!.trigger('click')
  expect(w.text()).toContain(topic.goodReaction);expect(w.text()).toContain('✓ Тема открыта · +2 доверия')
 }finally{w.unmount()}
})
