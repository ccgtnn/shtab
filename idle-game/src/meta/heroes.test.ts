import { expect,it } from 'vitest'
import { DAY_MS, type HeroIdentity } from '../core'
import { applyCommand,createInitialState,economyConfig,factionBonus,heroDefinition,heroStats,heroLevelCap,heroLevelCost,heroBreakthroughCost,needsHeroBreakthrough,type Command,type SaveState } from './index'
import { heroCatalog } from './hero-catalog'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
const catalog:readonly HeroIdentity[]=[
  {id:'test-r',name:'Тест R',faction:'aurora',role:'tank',rarity:'R',skillText:'Тест',portraitCrop:{cx:.5,cy:.5,size:.3}},
  {id:'test-sr',name:'Тест SR',faction:'forge',role:'tank',rarity:'SR',skillText:'Тест',portraitCrop:{cx:.5,cy:.5,size:.3}},
  {id:'test-ssr',name:'Тест SSR',faction:'nebula',role:'tank',rarity:'SSR',skillText:'Тест',portraitCrop:{cx:.5,cy:.5,size:.3}},
]
const config={...economyConfig,heroes:{...economyConfig.heroes,catalog}}
const initial=()=>{const s=createInitialState(42,0);s.balances={credits:1e9,heroXp:1e9,essence:1e9,crystals:0};return s}
function run(s:SaveState,cmd:Command,now=0,dev=false){
  const result=applyCommand(s,cmd,now,config,undefined,dev)
  if(!result.ok)throw Error(result.error)
  return result.value.state
}
function give(s:SaveState,id='test-ssr'){return run(s,{type:'dev-grant-hero',id},0,true)}
function level(s:SaveState,id='test-ssr'){return run(s,{type:'hero-level-up',id})}
function breakthrough(s:SaveState,id='test-ssr'){return run(s,{type:'hero-breakthrough',id})}
it('denies dev grants by default, checks unknown IDs and clones all crew state',()=>{
  const s=initial()
  expect(applyCommand(s,{type:'dev-grant-hero',id:'test-ssr'},0,config)).toEqual({ok:false,error:'INVALID_COMMAND'})
  expect(applyCommand(s,{type:'dev-grant-hero',id:'unknown'},0,config,undefined,true).ok).toBe(false)
  const granted=give(s)
  expect(s.heroes).toEqual({})
  const upgraded=level(granted)
  expect(granted.heroes['test-ssr']?.level).toBe(1)
  expect(upgraded.heroes['test-ssr']?.level).toBe(2)
  expect(granted.heroes['test-ssr']?.invested).toEqual({heroXp:0,credits:0,essence:0})
})
it('cost grows with level and existing B(C), consumes exact resources and gates each decade',()=>{
  let s=give(initial()),h=s.heroes['test-ssr']!
  const first=heroLevelCost(s,h,config)
  expect(first).toEqual({heroXp:279,credits:188,essence:0})
  const next=level(s)
  expect(next.balances.heroXp).toBe(s.balances.heroXp-first.heroXp)
  expect(heroLevelCost(next,next.heroes['test-ssr']!,config).credits).toBeGreaterThan(first.credits)
  const advanced={...config,breakthroughEnabled:true}
  expect(heroLevelCost({...s,maxReachedChapter:5},h,advanced).credits).toBeGreaterThan(first.credits)
  while(s.heroes['test-ssr']!.level<10)s=level(s)
  h=s.heroes['test-ssr']!
  expect(needsHeroBreakthrough(h,config)).toBe(true)
  expect(applyCommand(s,{type:'hero-level-up',id:'test-ssr'},0,config)).toEqual({ok:false,error:'BREAKTHROUGH_REQUIRED'})
  const cost=heroBreakthroughCost(s,h,config),b=breakthrough(s)
  expect(b.balances.essence).toBe(s.balances.essence-cost.essence)
  expect(b.heroes['test-ssr']!.breakthroughs).toEqual([10])
  expect(applyCommand(b,{type:'hero-breakthrough',id:'test-ssr'},0,config).ok).toBe(false)
  expect(level(b).heroes['test-ssr']!.level).toBe(11)
  const poor=give(createInitialState(42,0))
  expect(applyCommand(poor,{type:'hero-level-up',id:'test-ssr'},0,config)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
})
it('limits stars by rarity and converts excess copies to shards',()=>{
  let s=initial()
  for(const [id,cap] of [['test-r',3],['test-sr',4],['test-ssr',5]] as const){
    for(let i=0;i<cap+1;i++)s=give(s,id)
    expect(s.heroes[id]?.stars).toBe(cap)
    expect(heroLevelCap(s.heroes[id]!,config)).toBe(20+15*cap)
  }
  expect(s.shards).toBe(3)
})
it('applies rarity and star multipliers to the role profile',()=>{
  const r=heroDefinition('test-r',config)!,sr=heroDefinition('test-sr',config)!,ssr=heroDefinition('test-ssr',config)!
  expect(sr.baseStats.hp/r.baseStats.hp).toBeCloseTo(1.15)
  expect(ssr.baseStats.hp/r.baseStats.hp).toBeCloseTo(1.3)
  const s=give(initial()),h=s.heroes['test-ssr']!
  expect(heroStats(ssr,h,config).hp).toBe(Math.round(ssr.baseStats.hp*1.15))
  expect(heroStats(ssr,give(s).heroes['test-ssr']!,config).hp).toBe(Math.round(ssr.baseStats.hp*1.3))
  expect(heroStats(ssr,level(s).heroes['test-ssr']!,config).attack).toBeGreaterThan(heroStats(ssr,h,config).attack)
})
it('caps at 35 with one star and reaches 100 only after 5 stars and final breakthrough',()=>{
  let s=give(initial())
  while(s.heroes['test-ssr']!.level<35)s=needsHeroBreakthrough(s.heroes['test-ssr']!,config)?breakthrough(s):level(s)
  expect(applyCommand(s,{type:'hero-level-up',id:'test-ssr'},0,config)).toEqual({ok:false,error:'MAX_LEVEL'})
  for(let i=0;i<4;i++)s=give(s)
  while(s.heroes['test-ssr']!.level<95)s=needsHeroBreakthrough(s.heroes['test-ssr']!,config)?breakthrough(s):level(s)
  expect(heroLevelCap(s.heroes['test-ssr']!,config)).toBe(95)
  expect(applyCommand(s,{type:'hero-level-up',id:'test-ssr'},0,config).ok).toBe(false)
  s=breakthrough(s)
  expect(heroLevelCap(s.heroes['test-ssr']!,config)).toBe(100)
  while(s.heroes['test-ssr']!.level<100)s=level(s)
  expect(applyCommand(s,{type:'hero-level-up',id:'test-ssr'},0,config)).toEqual({ok:false,error:'MAX_LEVEL'})
})
it('refunds all actual investment even if prices changed, preserves stars, limits reset globally per day',()=>{
  const start=give(give(initial())),id='test-ssr'
  let s=start
  while(s.heroes[id]!.level<10)s=level(s)
  s=level(breakthrough(s))
  const invested=s.heroes[id]!.invested
  expect(invested.essence).toBeGreaterThan(0)
  const changed={...config,heroes:{...config.heroes,levelHours:100,breakthroughHours:100}}
  const result=applyCommand(s,{type:'hero-reset',id},0,changed)
  expect(result.ok).toBe(true)
  if(!result.ok)throw Error(result.error)
  const reset=result.value.state
  expect(reset.balances).toEqual(start.balances)
  expect(reset.heroes[id]).toEqual(start.heroes[id])
  const another=level(give(reset,'test-r'),'test-r')
  expect(applyCommand(another,{type:'hero-reset',id:'test-r'},0,config)).toEqual({ok:false,error:'RESET_LIMIT'})
  expect(run(another,{type:'hero-reset',id:'test-r'},DAY_MS).heroes['test-r']!.level).toBe(1)
})

it('matches forty approved catalog rows verbatim, with unique IDs and ten per faction',()=>{
  const ordinary=heroCatalog.filter(hero=>hero.faction!=='beyond')
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const rows=spec.split('## Прокачка')[0]!.split('\n').filter(line=>/^\| [a-z]+ \|/.test(line)&&!line.startsWith('| id |'))
    .map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()))
  expect(ordinary).toHaveLength(40)
  expect(new Set(ordinary.map(h=>h.id)).size).toBe(40)
  expect(['R','SR','SSR'].map(rarity=>ordinary.filter(h=>h.rarity===rarity).length)).toEqual([8,8,24])
  expect(ordinary.map(h=>[h.id,h.name,h.faction,h.role,h.rarity,h.skillText])).toEqual(rows)
  for(const faction of ['aurora','abyss','forge','nebula'] as const){
    const members=ordinary.filter(h=>h.faction===faction)
    expect(members).toHaveLength(10)
    expect(members.map(h=>h.rarity).sort()).toEqual(['R','R','SR','SR','SSR','SSR','SSR','SSR','SSR','SSR'])
    for(const h of members)expect(heroDefinition(h.id)?.baseStats.hp).toBeGreaterThan(0)
    expect(factionBonus(members.map(h=>h.faction))).toBe(.20)
  }
})
it('calculates faction bonus for empty, mixed, three, four and five matching slots without stacking',()=>{
  expect(factionBonus([])).toBe(0)
  expect(factionBonus([null,null,null,null,null])).toBe(0)
  expect(factionBonus(['aurora','aurora','forge','forge','nebula'])).toBe(0)
  expect(factionBonus(['aurora',null,'aurora',null,'aurora'])).toBe(.10)
  expect(factionBonus(['abyss','abyss','forge','abyss','forge'])).toBe(.10)
  expect(factionBonus(['forge','forge','forge','forge',null])).toBe(.10)
  expect(factionBonus(['nebula','nebula','nebula','nebula','nebula'])).toBe(.20)
})
it('keeps the approved progression coefficients and real catalog grant opt-in only',()=>{
  expect(economyConfig.heroes).toMatchObject({
    initialStars:1,rarityCap:{R:3,SR:4,SSR:5},rarityMultiplier:{R:1,SR:1.15,SSR:1.3},
    starBonus:.15,levelBonus:.05,costGrowth:1.05,levelHours:2.4,levelCreditsFactor:.65,levelXpFactor:1.45,breakthroughHours:20,breakthroughEvery:10,
    capBase:20,capPerStar:15,maxLevel:100,finalStars:5,finalBreakthroughLevel:95,shardsPerDuplicate:1
  })
  const state=createInitialState(42,0)
  expect(applyCommand(state,{type:'dev-grant-hero',id:'lyra'},0)).toEqual({ok:false,error:'INVALID_COMMAND'})
  const grant=applyCommand(state,{type:'dev-grant-hero',id:'lyra'},0,economyConfig,undefined,true)
  expect(grant.ok&&grant.value.state.heroes.lyra?.stars).toBe(1)
})

it('matches all approved portrait crops and keeps the square inside a 2:3 splash',()=>{
  const ordinary=heroCatalog.filter(hero=>hero.faction!=='beyond')
  const spec=readFileSync(resolve(cwd(),'idle-game/docs/v02-crew-campaign.md'),'utf8')
  const art=spec.split('## Арт (PR 5)')[1]!.split('## План PR')[0]!
  const rows=art.split('\n').filter(line=>/^\| [a-z]+ \|/.test(line)&&!line.startsWith('| id |'))
    .map(line=>line.split('|').slice(1,-1).map(cell=>cell.trim()))
    .map(([id,cx,cy,size])=>({id,portraitCrop:{cx:Number(cx),cy:Number(cy),size:Number(size)}}))
  expect(rows).toHaveLength(40)
  expect(ordinary.map(({id,portraitCrop})=>({id,portraitCrop}))).toEqual(rows)
  for(const {id,portraitCrop} of heroCatalog){
    const {cx,cy,size}=portraitCrop
    expect([cx,cy,size].every(Number.isFinite),id).toBe(true)
    expect(size,id).toBeGreaterThan(0)
    const halfWidth=size/2,halfHeight=halfWidth*2/3
    expect(cx-halfWidth,id).toBeGreaterThanOrEqual(0)
    expect(cx+halfWidth,id).toBeLessThanOrEqual(1)
    expect(cy-halfHeight,id).toBeGreaterThanOrEqual(0)
    expect(cy+halfHeight,id).toBeLessThanOrEqual(1)
    expect(heroDefinition(id)?.portraitCrop).toEqual(portraitCrop)
  }
})
