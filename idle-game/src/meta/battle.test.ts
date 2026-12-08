import { expect,it } from 'vitest'
import { battleUnit, runBalance } from './battle'
import { simulateBattle } from '../engines'
import { createHash } from 'node:crypto'
import { economyConfig } from './economy/config'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
it('matches the approved text of all twenty-eight skill rows and provides declarative skill data',()=>{
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const section=spec.split('## Навыки героинь (PR 3)')[1]!.split('## Кампания')[0]!
  const rows=section.split('\n').filter(s=>/^\| [a-z]+ \|/.test(s)&&!s.startsWith('| id |')).map(s=>s.split('|').slice(1,-1).map(c=>c.trim()))
  expect(rows).toHaveLength(28)
  for(const hero of economyConfig.heroes.catalog){
    expect(hero.skills?.ult.length).toBeGreaterThan(0)
    const text=hero.skillDetails!
    expect([hero.id,text.passive,text.ult,text.firstUpgrade,text.secondUpgrade]).toEqual(rows.find(r=>r[0]===hero.id))
  }
})
it('balance gates: solo SSR loses, random lineups 30–70%, mirrors finish >=95%',()=>{
  const original={...economyConfig,heroes:{...economyConfig.heroes,catalog:economyConfig.heroes.catalog.filter(h=>!['ingrid','kira','ferra','snezhana','eliana','vespera','ragna','yunona'].includes(h.id))}}
  const reports=[20261207,20261208,20261209,20261210,20261211,20261212].map(seed=>({seed,report:runBalance(original,seed)}))
  for(const {seed,report} of reports){
    console.log('BATTLE_BALANCE '+JSON.stringify({seed,...report}))
  }
  for(const {seed,report} of reports){
    expect(report.solo.every(x=>x.wins===0&&x.losses===64),String(seed)).toBe(true)
    expect(report.mirrorFinishRate,String(seed)).toBeGreaterThanOrEqual(.95)
  }
  for(const hero of original.heroes.catalog){
    const rows=reports.flatMap(({report})=>report.rates.filter(row=>row.id===hero.id))
    const played=rows.reduce((sum,row)=>sum+row.played,0),wins=rows.reduce((sum,row)=>sum+row.wins,0)
    expect(played,hero.id).toBeGreaterThan(0)
    const rate=wins/played
    expect(rate,hero.id).toBeGreaterThanOrEqual(.30)
    expect(rate,hero.id).toBeLessThanOrEqual(.70)
  }
},60_000)



it('golden event logs of original twelve heroes at one star match main 19e0b6c',()=>{
  // SHA-256 of JSON.stringify(result.events), recorded on the original main and
  // independently checked on the wave-two branch before committing these fixtures.
  const fixtures=[
    {seed:17,a:['seira','vale','lyra','mia','nox'],b:['gretta','echo','selena','tara','airi'],winner:'A',durationMs:3900,sha256:'5e75bd4a0ea91c577ccf5ba201bd56a59c12ac832f7248544617c4b78bc32a14'},
    {seed:42,a:['gretta','echo','pix','runa','airi'],b:['seira','vale','lyra','nox','selena'],winner:'B',durationMs:8800,sha256:'375116b451ee075ba3b81d236900772e92332b8c0b846e96d8cc0b60e17b9626'},
    {seed:20261207,a:['seira','echo','mia','tara','runa'],b:['gretta','vale','lyra','pix','nox'],winner:'B',durationMs:5800,sha256:'f55a13d8302b8d8e42cdd13ea38419c10c82a2f23a4017607f7ddf50494521d9'},
  ]
  for(const {seed,a,b,winner,durationMs,sha256} of fixtures){
    const result=simulateBattle({units:a.map((id,i)=>battleUnit(id,30,1,'A-'+i))},{units:b.map((id,i)=>battleUnit(id,30,1,'B-'+i))},seed)
    expect(result.winner,String(seed)).toBe(winner)
    expect(result.durationMs,String(seed)).toBe(durationMs)
    expect(createHash('sha256').update(JSON.stringify(result.events)).digest('hex'),String(seed)).toBe(sha256)
  }
})

it('expanded roster keeps aggregated win rates 30–70% and every SSR 35–62%',()=>{
 const reports=[20261207,20261208,20261209,20261210,20261211,20261212].map(seed=>runBalance(economyConfig,seed))
 console.log('WAVE_BALANCE '+JSON.stringify({mirrors:reports.map(r=>r.mirrorFinishRate),rates:economyConfig.heroes.catalog.map(h=>{const rows=reports.flatMap(r=>r.rates.filter(x=>x.id===h.id));return {id:h.id,rarity:h.rarity,played:rows.reduce((n,r)=>n+r.played,0),wins:rows.reduce((n,r)=>n+r.wins,0)}})}))
 for(const report of reports){
  expect(report.solo.every(r=>r.losses===64)).toBe(true)
  expect(report.mirrorFinishRate).toBeGreaterThanOrEqual(.95)
 }
 for(const hero of economyConfig.heroes.catalog){
  const rows=reports.flatMap(report=>report.rates.filter(row=>row.id===hero.id))
  const played=rows.reduce((sum,row)=>sum+row.played,0),wins=rows.reduce((sum,row)=>sum+row.wins,0)
  const rate=wins/played
  expect(rate,hero.id).toBeGreaterThanOrEqual(hero.rarity==='SSR'?.35:.30)
  expect(rate,hero.id).toBeLessThanOrEqual(hero.rarity==='SSR'?.62:.70)
 }
},60000)
