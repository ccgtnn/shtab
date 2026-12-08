import { expect,it } from 'vitest'
import { next, type Rarity } from '../core'
import { applyCommand,baseRarity,createInitialState,drawSummon,economyConfig,repairStarter,heroDefinition,type SaveState,type Command } from './index'
const c=economyConfig.summon, catalog=economyConfig.heroes.catalog
const run=(state:SaveState,command:Command)=>{
  const r=applyCommand(state,command,0)
  if(!r.ok)throw Error(r.error)
  return r.value.state
}
const funded=(seed=42)=>{const s=createInitialState(seed,0);s.balances.crystals=2000;return s}
it('100000 rolls: base rates and long-run rarity distribution with hard pity match theoretical expectations',()=>{
  const n=100_000
  let rng=123456789
  const base:Record<Rarity,number>={R:0,SR:0,SSR:0}
  const actual:Record<Rarity,number>={R:0,SR:0,SSR:0}
  const byId:Record<string,number>={}
  let cursor={rng,pity:0}
  for(let i=0;i<n;i++){
    const x=next(rng);rng=x.nextState;base[baseRarity(x.value)]++
    const d=drawSummon(cursor,[]);cursor=d.cursor;actual[d.hero.rarity]++
    byId[d.hero.id]=(byId[d.hero.id]??0)+1
    if(cursor.pity>=c.pityLimit)throw Error('Pity overflow')
  }
  const effectiveSSR=c.chances.SSR/(1-(1-c.chances.SSR)**c.pityLimit)
  const scale=(1-effectiveSSR)/(1-c.chances.SSR)
  const effective={R:c.chances.R*scale,SR:c.chances.SR*scale,SSR:effectiveSSR}
  for(const rarity of ['R','SR','SSR'] as const){
    expect(Math.abs(base[rarity]/n-c.chances[rarity])).toBeLessThanOrEqual(.005)
    expect(Math.abs(actual[rarity]/n-effective[rarity])).toBeLessThanOrEqual(.005)
    const pool=catalog.filter(h=>h.rarity===rarity)
    for(const hero of pool)expect(Math.abs(byId[hero.id]!/n-effective[rarity]/pool.length)).toBeLessThanOrEqual(.005)
  }
  console.log('Summon base / with pity (%)',Object.fromEntries(Object.keys(base).map(k=>[k,[base[k as Rarity]/1000,actual[k as Rarity]/1000]])))
})
it('forces the 50th pull and resets pity on every SSR including ordinary rolls',()=>{
  const forced=drawSummon({rng:1,pity:49},[])
  expect(forced.hero.rarity).toBe('SSR')
  expect(forced.cursor.pity).toBe(0)
  let cursor={rng:42,pity:0},ordinary=false
  for(let i=0;i<500;i++){
    const before=cursor.pity,d=drawSummon(cursor,[])
    cursor=d.cursor
    if(d.hero.rarity==='SSR'){expect(cursor.pity).toBe(0);if(before<49)ordinary=true}
    else expect(cursor.pity).toBe(before+1)
  }
  expect(ordinary).toBe(true)
})
it('uses a 75% wishlist branch, with fallback uniform across all SSR (including wishes)',()=>{
  const wishlist=['lyra','nox'],n=100_000
  let cursor={rng:98765,pity:0},ssr=0,selected=0,hits=0
  const counts:Record<string,number>={}
  for(let i=0;i<n;i++){
    const d=drawSummon(cursor,wishlist);cursor=d.cursor
    if(d.hero.rarity!=='SSR')continue
    ssr++
    if(d.wishlistSelected){selected++;expect(wishlist).toContain(d.hero.id)}
    if(wishlist.includes(d.hero.id))hits++
    counts[d.hero.id]=(counts[d.hero.id]??0)+1
  }
  expect(Math.abs(selected/ssr-.75)).toBeLessThan(.02)
  expect(Math.abs(hits/ssr-(.75+.25*wishlist.length/catalog.filter(h=>h.rarity==='SSR').length))).toBeLessThan(.02)
  expect(Math.abs(counts.lyra!/ssr-counts.nox!/ssr)).toBeLessThan(.025)
})
it('repairs deliberately bad starter rolls from the end, deterministically, without changing input',()=>{
  const mia=catalog.find(h=>h.id==='mia')!,draws=Array.from({length:10},()=>mia)
  const fixed=repairStarter(draws)
  expect(fixed).toEqual(repairStarter(draws))
  expect(fixed).toHaveLength(10)
  expect(new Set(fixed.map(h=>h.id)).size).toBeGreaterThanOrEqual(5)
  expect(fixed.some(h=>h.rarity!=='R')).toBe(true)
  expect(repairStarter(draws,{...economyConfig,summon:{...economyConfig.summon,starterBalanced:false}}).slice(0,6)).toEqual(draws.slice(0,6))
  expect(fixed[0]).toBe(mia)
  expect(draws.every(h=>h===mia)).toBe(true)
})
it('starter gives at least five different and one SR+ on 1000 seeds, costs nothing and cannot be repeated',()=>{
  for(let seed=0;seed<1000;seed++){
    const state=createInitialState(seed,0),s=run(state,{type:'summon-starter'})
    expect(s.starterSummonUsed).toBe(true)
    expect(s.balances.crystals).toBe(0)
    expect(s.lastSummon).toHaveLength(10)
    expect(new Set(s.lastSummon.map(x=>x.id)).size).toBeGreaterThanOrEqual(5)
    expect(s.lastSummon.some(x=>heroDefinition(x.id)?.rarity!=='R')).toBe(true)
    const distinct=[...new Set(s.lastSummon.map(x=>x.id))].map(id=>heroDefinition(id)!)
    expect(distinct.filter(h=>h.role==='tank'||h.role==='fighter').length).toBeGreaterThanOrEqual(2)
    expect(distinct.filter(h=>h.role!=='tank'&&h.role!=='fighter').length).toBeGreaterThanOrEqual(3)
    expect(distinct.some(h=>h.role==='tank')).toBe(true)
    expect(distinct.some(h=>h.role==='support')).toBe(true)
    expect(distinct.some(h=>h.role==='mage'||h.role==='shooter')).toBe(true)
    expect(s.summonPity).toBeLessThan(50)
    expect(s.rng).toEqual(state.rng)
    expect(applyCommand(s,{type:'summon-starter'},0)).toEqual({ok:false,error:'STARTER_USED'})
    expect(state.heroes).toEqual({})
  }
})
it('spends 150/1350, persists RNG, refuses insufficient crystals without mutation',()=>{
  const s=funded(),a=run(s,{type:'summon-1'}),b=run(a,{type:'summon-10'})
  expect(a.balances.crystals).toBe(1850)
  expect(b.balances.crystals).toBe(500)
  expect(a.lastSummon).toHaveLength(1);expect(b.lastSummon).toHaveLength(10)
  expect(a.summonRng).not.toBe(s.summonRng)
  expect(b).toEqual(run(JSON.parse(JSON.stringify(a)) as SaveState,{type:'summon-10'}))
  expect(a.rng).toEqual(s.rng)
  expect(applyCommand(b,{type:'summon-10'},0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  expect(applyCommand(createInitialState(1,0),{type:'summon-1'},0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  expect(s.balances.crystals).toBe(2000)
})
it('validates wishlist, buys only listed SSR for 30 shards, grants stars and overflow shards',()=>{
  const s=funded();s.shards=180
  for(const ids of [['mia'],['lyra','lyra'],['lyra','nox','airi','selena','ingrid','kira'],['unknown']])
    expect(applyCommand(s,{type:'wishlist-set',ids},0).ok).toBe(false)
  expect(applyCommand(s,{type:'shard-buy',id:'lyra'},0).ok).toBe(false)
  let a=run(s,{type:'wishlist-set',ids:['lyra','nox']})
  expect(applyCommand(a,{type:'shard-buy',id:'airi'},0).ok).toBe(false)
  for(let i=1;i<=5;i++){a=run(a,{type:'shard-buy',id:'lyra'});expect(a.heroes.lyra?.stars).toBe(i)}
  a=run(a,{type:'shard-buy',id:'lyra'})
  expect(a.shards).toBe(1)
  expect(a.heroes.lyra?.stars).toBe(5)
  expect(a.summonRng).toBe(s.summonRng);expect(a.summonPity).toBe(s.summonPity)
  expect(applyCommand(a,{type:'shard-buy',id:'nox'},0)).toEqual({ok:false,error:'INSUFFICIENT_RESOURCES'})
  expect(run(a,{type:'wishlist-set',ids:[]}).wishlist).toEqual([])
  expect(s.shards).toBe(180)
})
it('summon outcomes accurately report new, star and shard via the common grant',()=>{
  const s=funded()
  const first=drawSummon({rng:s.summonRng,pity:s.summonPity},[]).hero
  const a=run(s,{type:'summon-1'})
  expect(a.lastSummon).toEqual([{id:first.id,kind:'new'}])
  const again={...a,summonRng:s.summonRng,summonPity:s.summonPity}
  const b=run(again,{type:'summon-1'})
  expect(b.lastSummon).toEqual([{id:first.id,kind:'star'}])
  const max={...b,summonRng:s.summonRng,summonPity:s.summonPity}
  max.heroes={...max.heroes,[first.id]:{...max.heroes[first.id]!,stars:economyConfig.heroes.rarityCap[first.rarity]}}
  const d=run(max,{type:'summon-1'})
  expect(d.lastSummon).toEqual([{id:first.id,kind:'shard'}])
  expect(d.shards).toBe(1)
})
