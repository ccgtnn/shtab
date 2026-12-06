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
  const reports=[20261207,20261208,20261209].map(seed=>({seed,report:runBalance(economyConfig,seed)}))
  for(const {seed,report} of reports){
    console.log('BATTLE_BALANCE '+JSON.stringify({seed,...report}))
  }
  for(const {seed,report} of reports){
    expect(report.solo.every(x=>x.wins===0&&x.losses===64),String(seed)).toBe(true)
    expect(report.rates.every(x=>x.played>0&&x.winRate<=.70),String(seed)).toBe(true)
    expect(report.mirrorFinishRate,String(seed)).toBeGreaterThanOrEqual(.95)
  }
},60_000)


it('diagnostic final candidate comparison (temporary)',()=>{
  for(const [noxAtk,airiAtk,pixAtk,miaAtk] of [[.68,.76,1.4,1.1],[.65,.72,1.5,1.1],[.70,.75,1.4,1.15],[.66,.75,1.5,1.15]] as const){
    const factors={...economyConfig.heroes.statFactors,nox:{attack:noxAtk,attackSpeed:.95},airi:{attack:airiAtk},pix:{attack:pixAtk},mia:{attack:miaAtk}}
    const config={...economyConfig,heroes:{...economyConfig.heroes,statFactors:factors}}
    console.log('TUNING '+JSON.stringify({noxAtk,airiAtk,pixAtk,miaAtk,reports:[20261207,20261208,20261209].map(seed=>{const r=runBalance(config,seed);return {rates:r.rates.map(x=>[x.id,x.winRate]),mirrors:r.mirrorFinishRate,solo:r.solo.every(x=>x.losses===64)}})}))
  }
},60_000)
