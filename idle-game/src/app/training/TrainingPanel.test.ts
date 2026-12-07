import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { expect,it,vi } from 'vitest'
import { DAY_MS,gameDayKeyFallback } from '../../core'
import { createInitialState } from '../../meta'
import { useGameStore } from '../store'
import TrainingPanel from './TrainingPanel.vue'

it('zone tiles are icon-only, with accessible status and matching title',async()=>{
  vi.useFakeTimers()
  const now=DAY_MS+9*3600000
  vi.setSystemTime(now)
  const pinia=createPinia(),game=useGameStore(pinia)
  const state=createInitialState(42,now),day=gameDayKeyFallback(now)
  state.localClaims['training-morning:'+day]=1
  game.view={...game.view,state}
  const w=mount(TrainingPanel,{global:{plugins:[pinia]}})
  try{
    const tiles=()=>w.findAll('.training-zone')
    function check(labels:string[],states:string[]){
      expect(tiles()).toHaveLength(3)
      tiles().forEach((tile,i)=>{
        expect(tile.text()).toBe(states[i]==='done'?'✓':'')
        expect(tile.find('.training-zone-check').exists()).toBe(states[i]==='done')
        expect(tile.attributes('aria-label')).toBe(labels[i])
        expect(tile.attributes('title')).toBe(labels[i])
        expect(tile.attributes('role')).toBe('img')
        expect(tile.classes()).toContain(states[i])
        expect(tile.get('img').attributes()).toMatchObject({width:'48',height:'48',alt:''})
      })
    }
    check(['Утро — выполнена','День — готова','Вечер — впереди'],['done','ready','upcoming'])
    expect(w.text()).toContain('День · Первый заход: 100%')
    vi.setSystemTime(DAY_MS+15*3600000)
    vi.advanceTimersByTime(1000)
    await w.vm.$nextTick()
    check(['Утро — выполнена','День — пропущена','Вечер — готова'],['done','missed','ready'])
    expect(w.text()).toContain('Вечер · Первый заход: 100%')
  }finally{w.unmount();vi.useRealTimers()}
})
