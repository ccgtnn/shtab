import { expect,it } from 'vitest'
import { runBalance } from './battle'
import { economyConfig } from './economy/config'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
it('matches the approved text of all twelve skill rows and provides declarative skill data',()=>{
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const section=spec.split('## Навыки героинь (PR 3)')[1]!.split('## Кампания')[0]!
  const rows=section.split('\n').filter(s=>/^\| [a-z]+ \|/.test(s)&&!s.startsWith('| id |')).map(s=>s.split('|').slice(1,-1).map(c=>c.trim()))
  expect(rows).toHaveLength(12)
  for(const hero of economyConfig.heroes.catalog){
    expect(hero.skills?.ult.length).toBeGreaterThan(0)
    const text=hero.skillDetails!
    expect([hero.id,text.passive,text.ult,text.star3,text.star5]).toEqual(rows.find(r=>r[0]===hero.id))
  }
})
it('balance gates: solo SSR loses, random lineups <=70%, mirrors finish >=95%',()=>{
  const report=runBalance()
  console.log('BATTLE_BALANCE '+JSON.stringify(report))
  expect(report.solo.every(x=>x.wins===0&&x.losses===64)).toBe(true)
  expect(report.rates.every(x=>x.played>0&&x.winRate<=.70)).toBe(true)
  expect(report.mirrorFinishRate).toBeGreaterThanOrEqual(.95)
},60_000)

it('diagnostic stat tuning candidates (temporary)',()=>{
  for(const [speed,attack] of [[.8,1],[.65,1],[.5,1],[.65,.85],[.5,.85],[.4,.8]] as const){
    const config={...economyConfig,heroes:{...economyConfig.heroes,statFactors:{selena:{attackSpeed:speed,attack}}}}
    const reports=[runBalance(config),runBalance(config,20261208)]
    console.log('TUNING '+JSON.stringify({speed,attack,reports:reports.map(r=>({rates:r.rates.map(x=>[x.id,x.winRate]),mirrors:r.mirrorFinishRate,solo:r.solo}))}))
  }
},120_000)
