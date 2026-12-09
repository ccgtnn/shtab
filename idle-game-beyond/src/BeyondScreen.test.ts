import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import BeyondScreen from './BeyondScreen.vue'
import { availableBeyond,beyondHeroes } from './logic'
it('opens heroes at chapter thresholds and keeps all five in the list',async()=>{
 expect(beyondHeroes.map(hero=>hero.chapter)).toEqual([21,31,41,51,61])
 expect(availableBeyond(20)).toHaveLength(0)
 expect(availableBeyond(21).map(h=>h.id)).toEqual(['zovushchaya'])
 expect(availableBeyond(61)).toHaveLength(5)
 const screen=mount(BeyondScreen,{props:{maxReachedChapter:20,artUrl:name=>'/art/'+name+'.webp'}})
 expect(screen.findAll('article')).toHaveLength(5)
 for(const [index,act] of ['III','IV','V','VI','VII'].entries())expect(screen.get('[data-hero="'+beyondHeroes[index]!.id+'"]').text()).toContain('Появится в начале акта '+act)
 await screen.setProps({maxReachedChapter:31})
 expect(screen.findAll('article img')).toHaveLength(2)
 expect(screen.get('[data-hero="poyushchaya"]').text()).toContain('Появится в начале акта VII')
 expect(screen.get('[data-hero="sadovnitsa"]').text()).toContain('Только призыв')
 await screen.get('article img').trigger('error');expect(screen.findAll('.silhouette')).toHaveLength(4)
 await screen.get('button').trigger('click');expect(screen.emitted('back')).toHaveLength(1)
 expect(beyondHeroes.every(h=>h.rarity==='SSR'&&h.faction==='beyond')).toBe(true)
})
