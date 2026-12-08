import { mount } from '@vue/test-utils'
import { expect,it,vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createInitialState } from '../../meta'
import ShipLife from './ShipLife.vue'
it('shows effects only for visible bands and pauses when the tab is hidden',async()=>{
 const state=createInitialState(42,0)
 const w=mount(ShipLife,{props:{levels:state.compartments}})
 expect(w.findAll('[data-compartment]')).toHaveLength(0)
 expect(w.findAll('.life-star')).toHaveLength(10)
 await w.setProps({levels:{...state.compartments,reactor:2,bridge:2}})
 expect(w.findAll('[data-compartment]').map(e=>e.attributes('data-compartment'))).toEqual(['bridge','reactor'])
 const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true)
 document.dispatchEvent(new Event('visibilitychange'));await w.vm.$nextTick()
 expect(w.get('.ship-life').classes()).toContain('paused')
 hidden.mockReturnValue(false);document.dispatchEvent(new Event('visibilitychange'));await w.vm.$nextTick()
 expect(w.get('.ship-life').classes()).not.toContain('paused')
 w.unmount();hidden.mockRestore()
})
it('keeps reduced-motion effects static and animates only opacity and transform',()=>{
 const css=readFileSync('idle-game/src/app/ship/ShipLife.vue','utf8').split('<style scoped>')[1]!
 expect(css).toContain('@media(prefers-reduced-motion:reduce){.ship-life * {animation:none}}')
 for(const keyframes of css.matchAll(/@keyframes[^@]+/g)){
  const declarations=[...keyframes[0].matchAll(/([\w-]+)\s*:/g)].map(match=>match[1])
  expect(declarations.every(key=>key==='opacity'||key==='transform')).toBe(true)
 }
})
