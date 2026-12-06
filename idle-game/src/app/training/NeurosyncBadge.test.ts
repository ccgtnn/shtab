import { mount } from '@vue/test-utils'
import { expect,it } from 'vitest'
import NeurosyncBadge from './NeurosyncBadge.vue'
it('displays zero and active bonus, opens training and uses brain art',async()=>{
  const w=mount(NeurosyncBadge,{props:{bonus:0,link:true}})
  expect(w.text()).toContain('Нейросинхрон 0% — пройди тренировку')
  expect(w.classes()).toContain('inactive')
  await w.setProps({bonus:.12})
  expect(w.text()).toBe('Нейросинхрон +12%')
  expect(w.get('img').attributes('src')).toContain('training-complete.webp')
  await w.trigger('click')
  expect(w.emitted('open')).toHaveLength(1)
  w.unmount()
})
