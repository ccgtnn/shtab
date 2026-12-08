import { expect,it } from 'vitest'
import { battleUnit,enemyTeam,enemyGrowth,campaignReleaseGrowth,heroCatalog,economyConfig,createInitialState,validWishlist,prepareTowerBattle,towerEnemies } from './index'
it('preserves all enemies through global stage 40 and isolates enemy stats and power normalization',()=>{
 const before={...economyConfig,heroes:{...economyConfig.heroes,catalog:heroCatalog.slice(0,28),statFactors:economyConfig.heroes.enemyStatFactors},campaign:{...economyConfig.campaign,releaseGrowthBonus:0}}
 for(let g=1;g<=40;g++)expect(enemyTeam(Math.ceil(g/20),(g-1)%20+1)).toEqual(enemyTeam(Math.ceil(g/20),(g-1)%20+1,before))
 const changed={...economyConfig,heroes:{...economyConfig.heroes,statFactors:{lyra:{hp:99,attack:99}}}}
 for(const g of [40,170,300]){
  const chapter=Math.ceil(g/20),stage=(g-1)%20+1
  expect(enemyTeam(chapter,stage,changed)).toEqual(enemyTeam(chapter,stage))
  const actual=enemyTeam(chapter,stage),old=enemyTeam(chapter,stage,before),factor=campaignReleaseGrowth(g)
  expect(factor).toBeCloseTo(g===40?1:g===170?1.075:1.15)
  for(let i=0;i<actual.length;i++)for(const stat of ['hp','attack','defense','attackSpeed'] as const)expect(actual[i]!.stats[stat]).toBeCloseTo(old[i]!.stats[stat]*factor)
 }
 const s=createInitialState(42,0);s.maxReachedChapter=11
 for(const h of heroCatalog.filter(h=>['seira','vale','lyra','mia','nox'].includes(h.id)))s.heroes[h.id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 s.squad=['seira','vale','lyra','mia','nox']
 const tower=prepareTowerBattle(s,1,'2026-12-08')!.receipt
 expect(tower.teamB.map(u=>u.heroId)).toEqual(enemyTeam(10,2).map(u=>u.heroId))
 const oldTower=towerEnemies(60,before),newTower=towerEnemies(60)
 for(let i=0;i<newTower.length;i++)for(const stat of ['hp','attack','defense','attackSpeed'] as const)expect(newTower[i]!.stats[stat]).toBeCloseTo(oldTower[i]!.stats[stat]*1.15)
 expect(enemyGrowth(182,economyConfig)).toBeGreaterThan(0)
})
it('accepts five unique SSR wishes and retains the approved player profile independently',()=>{
 expect(economyConfig.summon.wishlistLimit).toBe(5)
 expect(validWishlist(['lyra','nox'])).toBe(true)
 expect(validWishlist(['talia','dina','bastia','mirazh','lu'])).toBe(true)
 expect(validWishlist(['talia','dina','bastia','mirazh','lu','jun'])).toBe(false)
 expect(economyConfig.heroes.statFactors.gekla).toBeUndefined()
 expect(battleUnit('lyra',30,1,'A').stats.hp).not.toBe(battleUnit('lyra',30,1,'A',{...economyConfig,heroes:{...economyConfig.heroes,statFactors:economyConfig.heroes.enemyStatFactors}}).stats.hp)
})
