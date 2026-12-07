import {formatInteger} from '../format-number'
import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,economyConfig,applyCommand,heroDefinition,heroStats,positionFor,teamPower,zeroInvestment,type SaveState } from '../../meta'
import type { HeroIdentity } from '../../core'
import CrewView from './CrewView.vue'
import { crewEntries } from './crew-model'

it('shows an empty collection, shards and summon entry',async()=>{
  const w=mount(CrewView,{props:{state:createInitialState(42,0),busy:false,dispatch:vi.fn(async()=>true)}})
  expect(w.text()).toContain('Экипаж пока пуст')
  expect(w.text()).toContain('Осколки: 0')
  await w.findAll('button').find(b=>b.text()==='Призыв')!.trigger('click')
  expect(w.emitted('summon')).toHaveLength(1)
  w.unmount()
})
it('renders a collected heroine and routes actions without doing economy in UI',async()=>{
  const catalog:HeroIdentity[]=[{id:'test-hero',name:'Тест',faction:'aurora',role:'tank',rarity:'SSR',skillText:'Тестовый навык',portraitCrop:{cx:.5,cy:.5,size:.3}}]
  const config={...economyConfig,heroes:{...economyConfig.heroes,catalog}}
  const initial=createInitialState(42,0)
  const result=applyCommand(initial,{type:'dev-grant-hero',id:'test-hero'},0,config,undefined,true)
  if(!result.ok)throw Error(result.error)
  const dispatch=vi.fn(async()=>true)
  const w=mount(CrewView,{props:{state:result.value.state,busy:false,dispatch,config}})
  expect(w.text()).toContain('Аврора · Танк · SSR')
  expect(w.get('.crew-portrait').attributes('src')).toContain('hero-test-hero-face.webp')
  expect(w.find('.crew-splash').exists()).toBe(false)
  expect(w.find('dl').exists()).toBe(false)
  await w.get('.crew-row').trigger('click')
  expect(w.get('.hero-page h2').text()).toBe('Тест')
  await w.findAll('button').find(b=>b.text().includes('Навык'))!.trigger('click')
  expect(w.text()).toContain('Тестовый навык')
  await w.findAll('button').find(b=>b.text().includes('Героиня'))!.trigger('click')
  await w.findAll('button').find(b=>b.text().startsWith('Улучшить'))!.trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'hero-level-up',id:'test-hero'})
  w.unmount()
})
const progress=(level=1,stars=1)=>({level,stars,breakthroughs:[],invested:zeroInvestment()})
function roster():SaveState{
  const state=createInitialState(42,0)
  state.heroes={mia:progress(25,3),lyra:progress(),seira:progress()}
  state.squad=['seira',null,'mia',null,null]
  return state
}
it('sorts by single-unit campaign power, then name, marking only squad members',async()=>{
  const identity=(id:string,name:string,rarity:HeroIdentity['rarity']):HeroIdentity=>({id,name,rarity,faction:'aurora',role:'tank',skillText:'—',portraitCrop:{cx:.5,cy:.5,size:.3}})
  const catalog=[identity('z','Яна','SR'),identity('a','Анна','SR'),identity('r','Ада','R'),identity('top','Зоя','R'),identity('ssr','Элла','SSR')]
  const config={...economyConfig,heroes:{...economyConfig.heroes,catalog,rarityMultiplier:{R:1,SR:1,SSR:1}}}
  const state=createInitialState(42,0)
  state.heroes={z:progress(),a:progress(),r:progress(),top:progress(2,2),ssr:progress()}
  state.squad=['a',null,null,null,null]
  const entries=crewEntries(state,config)
  expect(entries.map(e=>e.def.id)).toEqual(['top','r','a','ssr','z'])
  expect(entries.slice(1).every(e=>e.power===entries[1]!.power)).toBe(true)
  for(const entry of entries){
    const def=heroDefinition(entry.def.id,config)!
    const hero=state.heroes[def.id]!
    expect(entry.power).toBe(teamPower([{id:def.id,heroId:def.id,position:positionFor(def),stats:heroStats(def,hero,config),level:hero.level,stars:hero.stars,scale:1}],config))
  }
  const w=mount(CrewView,{props:{state,config,busy:false,dispatch:vi.fn(async()=>true)}})
  expect(w.findAll('.crew-row').map(row=>row.attributes('data-hero-id'))).toEqual(['top','r','a','ssr','z'])
  expect(w.findAll('.crew-squad-mark')).toHaveLength(1)
  expect(w.get('[data-hero-id="a"] .crew-squad-mark').attributes('aria-label')).toBe('В отряде')
  expect(w.get('[data-hero-id="top"] .crew-power').text()).toBe(formatInteger(entries[0]!.power))
  w.unmount()
})
it('opens the selected heroine, navigates in list order and retains the active tab only while paging',async()=>{
  const state=roster()
  const w=mount(CrewView,{props:{state,busy:false,dispatch:vi.fn(async()=>true)}})
  const ids=w.findAll('.crew-row').map(row=>row.attributes('data-hero-id'))
  const next='[aria-label="Следующая героиня"]',prev='[aria-label="Предыдущая героиня"]'
  await w.get('[data-hero-id="'+ids[0]+'"]').trigger('click')
  expect(w.get('.hero-page h2').text()).toBe(heroDefinition(ids[0]!)!.name)
  expect(w.get(prev).attributes('disabled')).toBeDefined()
  expect(w.get('.hero-tab[aria-pressed="true"]').text()).toContain('Героиня')
  await w.findAll('.hero-tab').find(b=>b.text().includes('Навык'))!.trigger('click')
  expect(w.text()).toContain('Пассивка')
  expect(w.text()).toContain('Ульта')
  await w.get(next).trigger('click')
  expect(w.get('.hero-page h2').text()).toBe(heroDefinition(ids[1]!)!.name)
  expect(w.get('.hero-tab[aria-pressed="true"]').text()).toContain('Навык')
  await w.get(next).trigger('click')
  expect(w.get('.hero-page h2').text()).toBe(heroDefinition(ids[2]!)!.name)
  expect(w.get(next).attributes('disabled')).toBeDefined()
  await w.get(prev).trigger('click')
  expect(w.get('.hero-page h2').text()).toBe(heroDefinition(ids[1]!)!.name)
  await w.findAll('.hero-tab').find(b=>b.text().includes('Экипировка'))!.trigger('click')
  expect(w.text()).toContain('Опыт экипировки')
  await w.get('.screen-back').trigger('click')
  await w.get('[data-hero-id="mia"]').trigger('click')
  expect(w.get('.hero-tab[aria-pressed="true"]').text()).toContain('Героиня')
  await w.findAll('.hero-tab').find(b=>b.text().includes('Навык'))!.trigger('click')
  expect(w.text()).toContain('1-е усиление · 2★')
  expect(w.text()).toContain('2-е усиление · 3★')
  expect(w.findAll('.hero-unlocked')).toHaveLength(2)
  await w.get('.screen-back').trigger('click')
  await w.get('[data-hero-id="lyra"]').trigger('click')
  await w.findAll('.hero-tab').find(b=>b.text().includes('Навык'))!.trigger('click')
  expect(w.text()).toContain('1-е усиление · 3★')
  expect(w.text()).toContain('2-е усиление · 5★')
  expect(w.findAll('.hero-unlocked')).toHaveLength(0)
  w.unmount()
})
it('preserves progression commands and disabled states on the detail screen',async()=>{
  const state=roster()
  state.heroes.seira=progress(10,1)
  const dispatch=vi.fn(async()=>true)
  const w=mount(CrewView,{props:{state,busy:false,dispatch}})
  await w.get('[data-hero-id="seira"]').trigger('click')
  const button=(label:string)=>w.findAll('button').find(b=>b.text().startsWith(label))!
  expect(button('Улучшить').attributes('disabled')).toBeDefined()
  expect(button('Прорыв').attributes('disabled')).toBeUndefined()
  await button('Прорыв').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'hero-breakthrough',id:'seira'})
  await button('Сбросить').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'hero-reset',id:'seira'})
  await w.setProps({state:{...state,heroes:{...state.heroes,seira:{...state.heroes.seira!,breakthroughs:[10]}}}})
  expect(button('Улучшить').attributes('disabled')).toBeUndefined()
  expect(button('Прорыв').attributes('disabled')).toBeDefined()
  await button('Улучшить').trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'hero-level-up',id:'seira'})
  await w.setProps({busy:true})
  for(const label of ['Улучшить','Прорыв','Сбросить'])expect(button(label).attributes('disabled')).toBeDefined()
  w.unmount()
})

it('shows personal auto-equip only inside heroine equipment and returns from storage',async()=>{
 const state=roster(),dispatch=vi.fn(async()=>true)
 const w=mount(CrewView,{props:{state,busy:false,dispatch}})
 expect(w.text()).not.toContain('Надеть лучшее')
 await w.findAll('button').find(b=>b.text().startsWith('Хранилище экипировки'))!.trigger('click')
 expect(w.get('.screen-header h2').text()).toBe('Хранилище экипировки')
 await w.get('.screen-back').trigger('click')
 expect(w.get('.screen-header h2').text()).toBe('Экипаж')
 await w.get('[data-hero-id="mia"]').trigger('click')
 await w.findAll('.hero-tab').find(b=>b.text().includes('Экипировка'))!.trigger('click')
 expect(w.findAll('.equip-slot')).toHaveLength(4)
 expect(w.findAll('.equip-empty')).toHaveLength(4)
 expect(w.findAll('.equip-slot').every(b=>b.text()==='')).toBe(true)
 expect(w.find('.equip-xp img').exists()).toBe(true)
 await w.findAll('button').find(b=>b.text()==='Надеть лучшее')!.trigger('click')
 expect(dispatch).toHaveBeenCalledWith({type:'equip-best-hero',heroId:'mia'})
 await w.get('.screen-back').trigger('click')
 expect(w.get('.screen-header h2').text()).toBe('Экипаж')
 w.unmount()
})

it('shows the Resonance level only for boosted squad members and dispatches both purchases',async()=>{
 const state=roster(),dispatch=vi.fn(async()=>true)
 state.maxReachedChapter=25;state.resonanceLevel=40
 state.balances={credits:1e7,heroXp:1e7,essence:1e7,crystals:0}
 const w=mount(CrewView,{props:{state,busy:false,dispatch}})
 expect(w.get('[data-hero-id="seira"]').text()).toContain('Ур. 40 (Резонанс)')
 expect(w.get('[data-hero-id="lyra"]').text()).toContain('Ур. 1')
 expect(w.get('[data-hero-id="lyra"]').text()).not.toContain('Резонанс')
 await w.findAll('button').find(b=>b.text()==='Резонанс · 40')!.trigger('click')
 expect(w.get('.screen-header h2').text()).toBe('Резонанс')
 expect(w.text()).toContain('Уровень 40 / 105')
 await w.findAll('button').find(b=>b.text()==='Повысить')!.trigger('click')
 await w.findAll('button').find(b=>b.text()==='Повысить ×10')!.trigger('click')
 expect(dispatch.mock.calls).toEqual([[{type:'resonance-upgrade',levels:1}],[{type:'resonance-upgrade',levels:10}]])
 await w.get('.screen-back').trigger('click')
 expect(w.get('.screen-header h2').text()).toBe('Экипаж')
 w.unmount()
})

it('sorts and filters the gallery independently of ownership counts',async()=>{
  const state=roster(),dispatch=vi.fn(async()=>true)
  state.heroes.lyra=progress(30,1)
  state.heroes.seira=progress(5,5)
  const w=mount(CrewView,{props:{state,busy:false,dispatch}})
  const ids=()=>w.findAll('.crew-row').map(row=>row.attributes('data-hero-id'))
  const [sort,faction,role,rarity]=w.findAll('.gallery-controls select')
  expect(w.get('.gallery-tabs').text()).toContain('Мои · 3')
  expect(w.get('.gallery-tabs').text()).toContain('Все · 3/'+economyConfig.heroes.catalog.length)
  await sort!.setValue('level')
  expect(ids()).toEqual(['lyra','mia','seira'])
  await sort!.setValue('stars')
  expect(ids()).toEqual(['seira','mia','lyra'])
  await sort!.setValue('rarity')
  expect(ids()[0]).toBe('lyra')
  const def=heroDefinition('mia')!
  await faction!.setValue(def.faction)
  await role!.setValue(def.role)
  await rarity!.setValue(def.rarity)
  expect(ids()).toEqual(['mia'])
  expect(w.get('.gallery-tabs').text()).toContain('Мои · 3')
  await w.findAll('button').find(b=>b.text()==='Сбросить')!.trigger('click')
  expect(ids()).toHaveLength(3)
  expect(w.findAll('.crew-row img.crew-portrait').every(img=>img.attributes('loading')==='lazy')).toBe(true)
  w.unmount()
})

it('shows standardized power, reads an unowned profile and pages through the same filtered list',async()=>{
  const state=roster(),dispatch=vi.fn(async()=>true)
  const w=mount(CrewView,{props:{state,busy:false,dispatch}})
  const oldIds=w.findAll('.crew-row').map(row=>row.attributes('data-hero-id'))
  await w.findAll('.gallery-tabs button')[1]!.trigger('click')
  expect(w.text()).toContain('Сила при равной прокачке')
  await w.findAll('.gallery-controls select')[0]!.setValue('rarity')
  await w.findAll('.gallery-controls select')[3]!.setValue('SSR')
  const rows=w.findAll('.crew-row'),ids=rows.map(row=>row.attributes('data-hero-id'))
  const unowned=rows.find(row=>row.classes('unowned'))!
  const id=unowned.attributes('data-hero-id')!,def=heroDefinition(id)!
  const standard=heroStats(def,progress(100,5),economyConfig)
  expect(unowned.get('.crew-power').text()).toBe(formatInteger(teamPower([{id,heroId:id,position:positionFor(def),stats:standard,stars:5,level:100,scale:1}])))
  await unowned.trigger('click')
  expect(w.text()).toContain('Не получена')
  expect(w.text()).toContain('Пассивка')
  expect(w.text()).toContain('Ульта')
  expect(w.text()).toContain('2-е усиление')
  expect(w.text()).not.toMatch(/Улучшить|Прорыв|Надеть лучшее/)
  expect(w.find('.hero-tab').exists()).toBe(false)
  const index=ids.indexOf(id)
  const direction=index<ids.length-1?'Следующая героиня':'Предыдущая героиня'
  await w.get('[aria-label="'+direction+'"]').trigger('click')
  expect(w.get('h2').text()).toBe(heroDefinition(ids[index+(index<ids.length-1?1:-1)]!)!.name)
  await w.get('.screen-back').trigger('click')
  expect(w.findAll('.crew-row').map(row=>row.attributes('data-hero-id'))).toEqual(ids)
  expect(w.findAll('.gallery-tabs button')[1]!.attributes('aria-pressed')).toBe('true')
  expect(w.findAll('select')[0]!.element.value).toBe('rarity')
  expect(w.findAll('select')[3]!.element.value).toBe('SSR')
  expect(oldIds).toHaveLength(3)
  expect(dispatch).not.toHaveBeenCalled()
  w.unmount()
})

it('compares owned reserve power to the weakest active squad member even when filtered out',async()=>{
  const state=roster()
  state.heroes.lyra=progress(100,5)
  const entries=crewEntries(state,economyConfig)
  const lyra=entries.find(entry=>entry.def.id==='lyra')!
  const weak=entries.filter(entry=>entry.inSquad).sort((a,b)=>a.power-b.power)[0]!
  expect(lyra.strongerThan).toEqual({name:weak.def.name,percent:100*(lyra.power-weak.power)/weak.power})
  const w=mount(CrewView,{props:{state,busy:false,dispatch:vi.fn(async()=>true)}})
  await w.findAll('select')[3]!.setValue('SSR')
  expect(w.get('[data-hero-id="lyra"]').text()).toContain('Сильнее '+weak.def.name+' на ')
  expect(w.findAll('.crew-row .crew-squad-mark')).toHaveLength(0)
  w.unmount()
})
