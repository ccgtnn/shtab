import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,economyConfig,applyCommand } from '../../meta'
import type { HeroIdentity } from '../../core'
import CrewView from './CrewView.vue'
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
  expect(w.text()).toContain('Тестовый навык')
  expect(w.get('.crew-portrait').attributes('src')).toContain('hero-test-hero-face.webp')
  await w.findAll('button').find(b=>b.text().startsWith('Улучшить'))!.trigger('click')
  expect(dispatch).toHaveBeenCalledWith({type:'hero-level-up',id:'test-hero'})
  w.unmount()
})
