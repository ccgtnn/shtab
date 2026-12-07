import { expect,it } from 'vitest'
import { readFileSync,existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { bossArtId,chapterLocation,locations,enemyTeam } from './index'

it('matches the approved chapter art table, including each boss portrait crop',()=>{
  const root=resolve(cwd(),'idle-game')
  const spec=readFileSync(resolve(root,'docs/v02-crew-campaign.md'),'utf8')
  const rows=spec.split('\n').filter(line=>/^\| [a-z-]+ \| [a-z-]+ \| [\d.]+,/.test(line)).map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()))
  expect(rows).toHaveLength(10)
  expect(locations.map(l=>[l.id,l.bossArtId,[l.portraitCrop.cx,l.portraitCrop.cy,l.portraitCrop.size].join(', ')])).toEqual(rows)
  expect(new Set(locations.map(l=>l.bossArtId)).size).toBe(10)
  for(const [i,loc] of locations.entries()){
    const {cx,cy,size}=loc.portraitCrop
    expect(size).toBeGreaterThan(0)
    expect(cx-size/2).toBeGreaterThanOrEqual(0)
    expect(cx+size/2).toBeLessThanOrEqual(1)
    // A square of size * width occupies size / 3 of the height on either side.
    expect(cy-size/3).toBeGreaterThanOrEqual(0)
    expect(cy+size/3).toBeLessThanOrEqual(1)
    for(const name of ['loc-'+loc.id,'boss-'+loc.bossArtId]){
      expect(existsSync(resolve(root,'art-src',name+'.jpg'))).toBe(true)
      expect(existsSync(resolve(root,'public/art',name+'.webp'))).toBe(true)
    }
    expect(existsSync(resolve(root,'public/art','boss-'+loc.bossArtId+'-face.webp'))).toBe(true)
    const unit=enemyTeam(i+1,20)[0]!
    expect(unit.bossId).toBe(loc.id)
    expect(bossArtId(unit.bossId)).toBe(loc.bossArtId)
    expect(chapterLocation(i+11).bossArtId).toBe(loc.bossArtId)
    expect(enemyTeam(i+1,15)[0]?.bossId).toBeUndefined()
  }
  expect(bossArtId(undefined)).toBeUndefined()
  expect(bossArtId('unknown')).toBeUndefined()
})
