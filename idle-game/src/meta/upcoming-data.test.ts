import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { upcomingHeroes } from './hero-catalog'
it('documents the hidden data separately without extending the approved live tables',()=>{
 const doc=readFileSync('idle-game/docs/v02-crew-campaign.md','utf8')
 const [live,upcoming]=doc.split('## Готовятся к выходу')
 expect(upcoming).toBeTruthy()
 for(const hero of upcomingHeroes){
  expect(live).not.toContain('| '+hero.id+' |')
  const details=hero.skillDetails!
  expect(upcoming).toContain('| '+[hero.id,details.passive,details.ult,details.firstUpgrade,details.secondUpgrade].join(' | ')+' |')
  for(const suffix of ['', '-face']){
   const bytes=readFileSync('idle-game/public/art/hero-'+hero.id+suffix+'.webp')
   expect(bytes.toString('ascii',0,4)).toBe('RIFF');expect(bytes.toString('ascii',8,12)).toBe('WEBP')
  }
 }
})
