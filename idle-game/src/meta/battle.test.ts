import { expect,it } from 'vitest'
import { runBalance } from './battle'
import { economyConfig } from './economy/config'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
it('matches the approved text of all twenty skill rows and provides declarative skill data',()=>{
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const section=spec.split('## Навыки героинь (PR 3)')[1]!.split('## Кампания')[0]!
  const rows=section.split('\n').filter(s=>/^\| [a-z]+ \|/.test(s)&&!s.startsWith('| id |')).map(s=>s.split('|').slice(1,-1).map(c=>c.trim()))
  expect(rows).toHaveLength(20)
  for(const hero of economyConfig.heroes.catalog){
    expect(hero.skills?.ult.length).toBeGreaterThan(0)
    const text=hero.skillDetails!
    expect([hero.id,text.passive,text.ult,text.firstUpgrade,text.secondUpgrade]).toEqual(rows.find(r=>r[0]===hero.id))
  }
})
it('balance gates: solo SSR loses, random lineups 30–70%, mirrors finish >=95%',()=>{
  const reports=[20261207,20261208,20261209].map(seed=>({seed,report:runBalance(economyConfig,seed)}))
  for(const {seed,report} of reports){
    console.log('BATTLE_BALANCE '+JSON.stringify({seed,...report}))
  }
  for(const {seed,report} of reports){
    expect(report.solo.every(x=>x.wins===0&&x.losses===64),String(seed)).toBe(true)
    expect(report.rates.every(x=>x.played>0&&x.winRate>=.30&&x.winRate<=.70),String(seed)).toBe(true)
    expect(report.mirrorFinishRate,String(seed)).toBeGreaterThanOrEqual(.95)
  }
},60_000)


