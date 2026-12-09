import { mount,flushPromises } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { applyCabins,emptyRelationship,initialCabins,trustData,relationship,valeScenes,type CabinsFacts } from './logic'
import ArcScene from './ArcScene.vue'
import CabinRoom from './CabinRoom.vue'
const facts:CabinsFacts={serverDay:'2026-12-09',nowMs:0,ownedHeroes:['vale'],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}}
const setup=()=>{const s=initialCabins();trustData(s).heroes.vale={...emptyRelationship(),trust:0};return s}
it('replaces Vale topics with conversations, persists replies and resumes after leaving',async()=>{
 let state=setup()
 const screen=mount(CabinRoom,{props:{hero:{id:'vale',name:'Вейл',faction:'abyss',rarity:'SR',owned:true},cabins:state,facts,artUrl:name=>name+'.webp',dispatch:async action=>{
  const out=applyCabins(state,action,facts);if(!out)return false
  state=out.state;await screen.setProps({cabins:state});return true
 }}})
 expect(screen.text()).toContain('Разговоры');expect(screen.text()).not.toContain('Общие темы')
 expect(screen.text()).toContain('Нужно доверие 10')
 await screen.findAll('button').find(button=>button.text().includes('1.1 ·'))!.trigger('click');await flushPromises()
 let scene=screen.getComponent(ArcScene)
 expect(scene.text()).toContain(valeScenes[0]!.nodes[0]!.text)
 await scene.findAll('.arc-button')[1]!.trigger('click');await flushPromises()
 const progress=structuredClone(relationship(state,'vale').arcs['1'])
 expect(progress).toMatchObject({node:'n1:reply:1',score:1})
 expect(scene.text()).toContain(valeScenes[0]!.nodes[0]!.answers[1]!.reply.text)
 await scene.get('.leave').trigger('click')
 expect(screen.findComponent(ArcScene).exists()).toBe(false)
 await screen.findAll('button').find(button=>button.text().includes('Продолжить'))!.trigger('click');await flushPromises()
 scene=screen.getComponent(ArcScene)
 expect(relationship(state,'vale').arcs['1']).toEqual(progress)
 expect(scene.text()).toContain(valeScenes[0]!.nodes[0]!.answers[1]!.reply.text)
 await scene.findAll('.arc-button').find(button=>button.text()==='Дальше')!.trigger('click');await flushPromises()
 expect(scene.findAll('.arc-button').filter(button=>!button.classes('leave'))).toHaveLength(2)
 expect(scene.text()).not.toContain(valeScenes[0]!.nodes[1]!.answers[0]!.text)
 screen.unmount()
})
it('renders action answers in italics, shows flagged headphones and falls back to the home art',async()=>{
 const state=setup(),room=relationship(state,'vale')
 room.flags=['vale_heard_milk'];room.arcs['1']={scene:1,node:'n2',score:1,results:[]};room.sceneDay=facts.serverDay
 const screen=mount(ArcScene,{props:{state,sceneId:'1.1',artUrl:name=>name+'.webp',busy:false,dispatch:()=>true},global:{stubs:{transition:false}}})
 expect(screen.text()).toContain('🎧')
 await screen.get('img').trigger('error')
 expect(screen.get('img').attributes('src')).toBe('hero-vale-home.webp')
 room.arcs['1'].node='n3';await screen.setProps({state:JSON.parse(JSON.stringify(state))})
 expect(screen.get('.action').text()).toBe('(Промолчать.)')
 screen.unmount()
})
