import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { createInitialState,enemyTeam,locations } from '../../meta'
import CampaignView from './CampaignView.vue'
import BattlePortrait from './BattlePortrait.vue'

it('campaign renders all ten locations and the chapter boss splash only on stage 20',async()=>{
  const state=createInitialState(42,0)
  state.campaign={chapter:1,stage:20}
  const w=mount(CampaignView,{props:{state,day:'1970-01-01',busy:false,dispatch:vi.fn(async()=>true)}})
  try{
    expect(w.findAll('.location-card img').map(x=>x.attributes('src')?.split('/').at(-1))).toEqual(locations.slice(0,10).map(l=>'loc-'+l.id+'.webp'))
    expect(w.get('.chapter-boss-splash img').attributes('src')).toContain('boss-raider-captain.webp')
    expect(w.get('.campaign-enemies img').attributes('src')).toContain('boss-raider-captain-face.webp')
    await w.get('button[aria-label="Этап 1-19"]').trigger('click')
    expect(w.find('.chapter-boss-splash').exists()).toBe(false)
    await w.get('button[aria-label="Этап 1-20"]').trigger('click')
    expect(w.find('.chapter-boss-splash').exists()).toBe(true)
  }finally{w.unmount()}
})
it('shared battle portrait uses boss face art, keeps fallback for missing assets',async()=>{
  const w=mount(BattlePortrait,{props:{unit:enemyTeam(10,20)[0]!,enemy:true}})
  try{
    expect(w.get('img').attributes('src')).toContain('boss-devourer-face.webp')
    expect(w.get('img').classes()).not.toContain('enemy-face')
    await w.get('img').trigger('error')
    expect(w.get('img').attributes('src')).toContain('hero-')
    expect(w.get('img').classes()).toContain('enemy-face')
    await w.setProps({unit:enemyTeam(2,20)[0]!})
    expect(w.get('img').attributes('src')).toContain('boss-sand-golem-face.webp')
  }finally{w.unmount()}
})
