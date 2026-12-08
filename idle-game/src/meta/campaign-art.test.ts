import { expect,it } from 'vitest'
import { readFileSync,existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { bossArtId,chapterLocation,locations,enemyTeam,storyChapters,storyActs,echoArrival } from './index'

it('matches the approved chapter art table, including each boss portrait crop',()=>{
  const root=resolve(cwd(),'idle-game')
  // Sparse checkouts retain source entries in Git even when JPGs are not materialized.
  const sources=new Map(execFileSync('git',['ls-files','-v','--','idle-game/art-src/'],{cwd:resolve(root,'..'),encoding:'utf8'}).trim().split('\n').map(line=>[line.slice(2),line[0]]))
  const spec=readFileSync(resolve(root,'docs/v02-crew-campaign.md'),'utf8')
  const rows=spec.split('\n').filter(line=>/^\| [a-z-]+ \| [a-z-]+ \| [\d.]+,/.test(line)).map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()))
  expect(rows).toHaveLength(10)
  expect(locations.slice(0,10).map(l=>[l.id,l.bossArtId,[l.portraitCrop.cx,l.portraitCrop.cy,l.portraitCrop.size].join(', ')])).toEqual(rows)
  expect(new Set(locations.map(l=>l.bossArtId)).size).toBe(20)
  for(const [i,loc] of locations.entries()){
    const {cx,cy,size}=loc.portraitCrop
    expect(size).toBeGreaterThan(0)
    expect(cx-size/2).toBeGreaterThanOrEqual(0)
    expect(cx+size/2).toBeLessThanOrEqual(1)
    // A square of size * width occupies size / 3 of the height on either side.
    expect(cy-size/3).toBeGreaterThanOrEqual(0)
    expect(cy+size/3).toBeLessThanOrEqual(1)
    for(const name of ['loc-'+loc.id,'boss-'+loc.bossArtId]){
      const source='idle-game/art-src/'+name+'.jpg'
      expect(sources.has(source)).toBe(true)
      // Full checkouts still require the original file; only Git's skip-worktree permits absence.
      expect(existsSync(resolve(root,'art-src',name+'.jpg'))||sources.get(source)==='S').toBe(true)
      expect(existsSync(resolve(root,'public/art',name+'.webp'))).toBe(true)
    }
    expect(existsSync(resolve(root,'public/art','boss-'+loc.bossArtId+'-face.webp'))).toBe(true)
    const unit=enemyTeam(i+1,20)[0]!
    expect(unit.bossId).toBe(loc.id)
    expect(bossArtId(unit.bossId)).toBe(loc.bossArtId)
    expect(chapterLocation(i+21).bossArtId).toBe(loc.bossArtId)
    expect(enemyTeam(i+1,15)[0]?.bossId).toBeUndefined()
  }
  expect(bossArtId(undefined)).toBeUndefined()
  expect(bossArtId('unknown')).toBeUndefined()
})

it('ships all twenty chapters and the exact narrative in story.md',()=>{
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/story.md'),'utf8')
  const chapters=[...spec.matchAll(/^### Гл\. (\d+) · ([a-z-]+) · ([^\n]+)\n\*\*Прибытие\.\*\* ([^\n]+)\n\*\*Босс\.\*\* boss-([a-z-]+) · ([^:\n]+): ([^\n]+)\n\*\*Победа\.\*\* ([^\n]+)/gm)]
  expect(chapters).toHaveLength(20)
  for(const [,n,id,name,arrival,boss,bossName,line,victory] of chapters){
    expect(locations[Number(n)-1]).toMatchObject({id,name,bossArtId:boss,bossName})
    expect(storyChapters[Number(n)-1]).toEqual({arrival,bossLine:line!.replace(/^\(описание\) /,''),description:line!.startsWith('(описание)'),victory})
  }
  expect(storyActs.map(act=>act.prologue)).toEqual([...spec.matchAll(/^### Пролог\n([^\n]+)/gm)].map(m=>m[1]))
  expect(storyActs.map(act=>act.epilogue)).toEqual([...spec.matchAll(/^### Эпилог акта\n([^\n]+)/gm)].map(m=>m[1]))
  expect(spec).toContain(echoArrival)
})
