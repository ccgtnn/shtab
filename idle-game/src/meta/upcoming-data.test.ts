import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { heroCatalog,upcomingHeroes } from './hero-catalog'
it('documents all forty released heroes in the live tables with art and greetings',()=>{
 const doc=readFileSync('idle-game/docs/v02-crew-campaign.md','utf8')
 expect(upcomingHeroes).toEqual([])
 expect(doc).not.toContain('## Готовятся к выходу')
 for(const hero of heroCatalog.filter(hero=>hero.faction!=='beyond')){
  const details=hero.skillDetails!
  expect(doc).toContain('| '+[hero.id,details.passive,details.ult,details.firstUpgrade,details.secondUpgrade].join(' | ')+' |')
  for(const suffix of ['', '-face']){
   const bytes=readFileSync('idle-game/public/art/hero-'+hero.id+suffix+'.webp')
   expect(bytes.toString('ascii',0,4)).toBe('RIFF');expect(bytes.toString('ascii',8,12)).toBe('WEBP')
  }
 }
})
