import { describe,expect,it } from 'vitest'
import { economyConfig,enemyTeam,heroDefinition,heroStats } from '../src/meta'
import { runProgression,summarize,waveConfig,scenario } from './progression-model'

describe('progression simulator',()=>{
  it('smoke: 30 days on two seeds with real commands and campaign battles',()=>{
    const runs=[1,2].map(seed=>runProgression('current',seed,30,true))
    const summary=summarize(runs)
    expect(summary.points.map(p=>p.day)).toEqual([1,7,30])
    for(const run of runs){
      expect(run.truncated).toBe(false)
      expect(run.firstChapterDay).toBeLessThanOrEqual(2)
      expect(run.battles).toBeGreaterThan(0)
      const last=run.checkpoints.at(-1)!
      expect(last.day).toBe(30)
      expect(last.chapter).toBeGreaterThan(1)
      expect(last.catalog).toBe(economyConfig.heroes.catalog.length)
      expect(last.summons).toBeGreaterThan(10)
      expect(last.power).toBeGreaterThan(run.checkpoints[0]!.power)
      expect(last.newPulls+last.starPulls+last.shardPulls).toBe(last.summons)
      expect(last.credits).toBeGreaterThanOrEqual(0)
      expect(last.loginCrystals).toBe(3000)
      expect(last.gearDrops).toBeGreaterThan(0)
      expect(last.gearCount).toBeGreaterThan(0)
      expect(last.gearBonus).toBeGreaterThan(0)
      expect(last.equipXp).toBeGreaterThanOrEqual(0)
    }
  },30000)
  it('releases eight exact clones per 90 days without changing campaign enemies or the real catalog',()=>{
    const base=economyConfig,expanded=waveConfig(base,91,true),count=base.heroes.catalog.length
    expect(waveConfig(base,90,true).heroes.catalog.length).toBe(count)
    expect(expanded.heroes.catalog.length).toBe(count+8)
    expect(waveConfig(base,730,true).heroes.catalog.length).toBe(count+64)
    expect(waveConfig(base,730,false).heroes.catalog.length).toBe(count)
    expect(base.heroes.catalog.length).toBe(count)
    const clones=expanded.heroes.catalog.filter(h=>h.id.startsWith('wave-1-'))
    expect(clones.every(hero=>hero.faction!=='beyond')).toBe(true)
    for(const clone of clones){
      const original=heroDefinition(clone.id.slice('wave-1-'.length),base)!
      const def=heroDefinition(clone.id,expanded)!
      expect(def.skills).toEqual(original.skills)
      expect(def.baseStats).toEqual(original.baseStats)
      expect(heroStats(def,{level:20,stars:3,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}},expanded)).toEqual(heroStats(original,{level:20,stars:3,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}},base))
    }
    expect(enemyTeam(15,20,expanded)).toEqual(enemyTeam(15,20,base))
  })
})

it('retains the b1 campaign through chapter 27 and the original difficulty in historical controls',()=>{
  for(const chapter of [1,10,20,25,27])expect(enemyTeam(chapter,20,scenario('current'))).toEqual(enemyTeam(chapter,20,scenario('b1')))
  expect(scenario('b1').campaign.endlessMidGrowth).toBeUndefined()
  expect(scenario('no-gear').campaign.enemyLevelLog).toBe(18)
  expect(scenario('gear').campaign.enemyLevelLog).toBe(18)
  expect(scenario('no-gear').campaign.endlessGrowth).toBe(1.0004)
  expect(scenario('current').equipment).toEqual(scenario('no-gear').equipment)
})

it('spends on Resonance after unlock and reports both contributions from real battles',()=>{
  const run=runProgression('current',1,120,true)
  const unlocked=run.checkpoints.find(r=>r.resonance>0)!
  const last=run.checkpoints.at(-1)!
  expect(unlocked.chapter).toBeGreaterThanOrEqual(25)
  expect(last.resonanceCap).toBeGreaterThan(100)
  expect(last.resonance).toBeGreaterThanOrEqual(unlocked.resonance)
  expect(run.checkpoints.some(point=>point.resonance>0&&point.resonancePower>0)).toBe(true)
  expect(last.gearPower).toBeGreaterThan(0)
  expect(last.equippedMythicTiers.reduce((sum,x)=>sum+x,0)).toBe(last.equippedMythic)
  expect(last.mythicTiers.reduce((sum,x)=>sum+x,0)).toBe(last.mythic)
},30000)
