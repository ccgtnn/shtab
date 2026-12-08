import { expect,it } from 'vitest'
import { applyCommand,createInitialState,drawSummon,economyConfig,validWishlist } from './index'
const ids=['ingrid','kira','ferra','snezhana','eliana','vespera','ragna','yunona']
it('makes both SSR waves available in random draws, wishlists, chosen chests and SSR tokens',()=>{
 const found=new Set<string>()
 for(let seed=1;seed<=1000;seed++)found.add(drawSummon({rng:seed,pity:economyConfig.summon.pityLimit-1},[]).hero.id)
 for(const id of ids){
  expect(found.has(id),id).toBe(true)
  expect(validWishlist([id])).toBe(true)
  const state=createInitialState(42,0)
  state.chest.points=60
  const chest=applyCommand(state,{type:'claim-chest',heroId:id},0)
  expect(chest.ok&&chest.value.state.heroes[id]?.stars).toBe(1)
  state.inventory['ssr-token']=1
  const token=applyCommand(state,{type:'open-item',itemId:'ssr-token',heroId:id},0)
  expect(token.ok&&token.value.state.heroes[id]?.stars).toBe(1)
 }
 expect(economyConfig.heroes.catalog.filter(h=>h.rarity==='R').map(h=>h.id)).toEqual(['mia','tara','pix','runa','kaeli','morra','bronnie','tea'])
 expect(economyConfig.heroes.catalog.filter(h=>h.rarity==='SR').map(h=>h.id)).toEqual(['seira','vale','gretta','echo','oriel','sirin','volta','astrid'])
})
