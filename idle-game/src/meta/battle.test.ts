import { expect,it } from 'vitest'
import { battleUnit, runBalance } from './battle'
import { simulateBattle } from '../engines'
import { createHash } from 'node:crypto'
import { economyConfig as currentEconomyConfig } from './economy/config'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
const economyConfig={...currentEconomyConfig,heroes:{...currentEconomyConfig.heroes,catalog:currentEconomyConfig.heroes.catalog.filter(hero=>hero.faction!=='beyond')}}
it('matches the approved text of all forty skill rows and provides declarative skill data',()=>{
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const section=spec.split('## Навыки героинь (PR 3)')[1]!.split('## Кампания')[0]!
  const rows=section.split('\n').filter(s=>/^\| [a-z]+ \|/.test(s)&&!s.startsWith('| id |')).map(s=>s.split('|').slice(1,-1).map(c=>c.trim()))
  expect(rows).toHaveLength(40)
  for(const hero of economyConfig.heroes.catalog){
    expect(hero.skills?.ult.length).toBeGreaterThan(0)
    const text=hero.skillDetails!
    expect([hero.id,text.passive,text.ult,text.firstUpgrade,text.secondUpgrade]).toEqual(rows.find(r=>r[0]===hero.id))
  }
})
it('golden event logs of original twelve heroes at one star match main 19e0b6c',()=>{
  // SHA-256 of JSON.stringify(result.events), recorded on the original main and
  // independently checked on the wave-two branch before committing these fixtures.
  const fixtures=[
    {seed:17,a:['seira','vale','lyra','mia','nox'],b:['gretta','echo','selena','tara','airi'],winner:'A',durationMs:3900,sha256:'5e75bd4a0ea91c577ccf5ba201bd56a59c12ac832f7248544617c4b78bc32a14'},
    {seed:42,a:['gretta','echo','pix','runa','airi'],b:['seira','vale','lyra','nox','selena'],winner:'B',durationMs:8800,sha256:'375116b451ee075ba3b81d236900772e92332b8c0b846e96d8cc0b60e17b9626'},
    {seed:20261207,a:['seira','echo','mia','tara','runa'],b:['gretta','vale','lyra','pix','nox'],winner:'B',durationMs:5800,sha256:'f55a13d8302b8d8e42cdd13ea38419c10c82a2f23a4017607f7ddf50494521d9'},
  ]
  const enemyConfig={...economyConfig,heroes:{...economyConfig.heroes,statFactors:economyConfig.heroes.enemyStatFactors}}
  for(const {seed,a,b,winner,durationMs,sha256} of fixtures){
    const result=simulateBattle({units:a.map((id,i)=>battleUnit(id,30,1,'A-'+i,enemyConfig))},{units:b.map((id,i)=>battleUnit(id,30,1,'B-'+i,enemyConfig))},seed)
    expect(result.winner,String(seed)).toBe(winner)
    expect(result.durationMs,String(seed)).toBe(durationMs)
    expect(createHash('sha256').update(JSON.stringify(result.events)).digest('hex'),String(seed)).toBe(sha256)
  }
})

it('40-hero rarity gates aggregate six seeds at level 30 / one star',()=>{
 const reports=[20261207,20261208,20261209,20261210,20261211,20261212].map(seed=>({seed,report:runBalance(economyConfig,seed)}))
 const rates=economyConfig.heroes.catalog.map(hero=>{
  const rows=reports.flatMap(({report})=>report.rates.filter(row=>row.id===hero.id))
  const played=rows.reduce((n,row)=>n+row.played,0),wins=rows.reduce((n,row)=>n+row.wins,0)
  return {id:hero.id,rarity:hero.rarity,played,wins,rate:wins/played}
 })
 console.log('RELEASE_BALANCE '+JSON.stringify({mirrors:reports.map(({seed,report})=>({seed,rate:report.mirrorFinishRate})),rates}))
 for(const {seed,report} of reports){
  expect(report.solo.every(row=>row.wins===0&&row.losses===64),String(seed)).toBe(true)
  expect(report.mirrorFinishRate,String(seed)).toBeGreaterThanOrEqual(.95)
 }
 const limits={SSR:[.45,.70],SR:[.33,.55],R:[.23,.48]} as const
 for(const row of rates){
  expect(row.played,row.id).toBeGreaterThan(0)
  expect(row.rate,row.id).toBeGreaterThanOrEqual(limits[row.rarity][0])
  expect(row.rate,row.id).toBeLessThanOrEqual(limits[row.rarity][1])
 }
 const mean=(rarity:string)=>{const rows=rates.filter(r=>r.rarity===rarity);return rows.reduce((sum,row)=>sum+row.rate,0)/rows.length}
 expect(mean('SSR')-mean('SR')).toBeGreaterThanOrEqual(.10)
 expect(mean('SR')-mean('R')).toBeGreaterThanOrEqual(.04)
},120000)
