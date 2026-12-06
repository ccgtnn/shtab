import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import { createInitialState,type ProfileHistory } from '../../meta'
import ProfileView from './ProfileView.vue'
const state=createInitialState(42,0)
const history:ProfileHistory={today:'2026-12-06',days:[{day:'2026-12-06',game:'stroop',sessions:2,best_level:220,avg_q:.8}],totals:[{game:'stroop',total_sessions:12,recent_avg_q:.75}],active_days:['2026-12-06']}
it('renders all five games and exact session summary',()=>{
  const view=mount(ProfileView,{props:{state,history}})
  expect(view.findAll('[data-game]')).toHaveLength(5)
  expect(view.get('[data-game="stroop"]').text()).toContain('75%')
  expect(view.get('[data-game="stroop"]').text()).toContain('12')
  expect(view.findAll('svg')).toHaveLength(1)
  view.unmount()
})
it('keeps local progress and hides unavailable charts and stats',()=>{
  const view=mount(ProfileView,{props:{state,history:null}})
  expect(view.get('.profile-index').text()).toBe('2')
  expect(view.findAll('[data-game]')).toHaveLength(5)
  expect(view.findAll('svg')).toHaveLength(0)
  expect(view.text()).toContain('график появится при подключении')
  view.unmount()
})
