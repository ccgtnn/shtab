import { expect,it } from 'vitest'
import { defaultBattleRules,starValue,type BattleUnitInput,type Effect,type Passive,type SkillSet } from '../../core'
import { simulateBattle } from './engine'
import { mitigatedDamage } from './runtime'
const empty:SkillSet={passive:[],ult:[]}
const unit=(id:string,skills:SkillSet=empty,overrides:Partial<BattleUnitInput>={}):BattleUnitInput=>({
  id,faction:'aurora',position:'front',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},stars:1,skills,...overrides
})
const short={...defaultBattleRules,limitMs:4000}
const run=(a:BattleUnitInput[],b:BattleUnitInput[],limitMs=4000)=>simulateBattle({units:a},{units:b},42,{...short,limitMs})
const passive=(trigger:Passive['trigger'],effects:Effect[],extra:Partial<Passive>={}):SkillSet=>({passive:[{trigger,effects,...extra}],ult:[]})
const still=(id:string)=>unit(id,empty,{stats:{hp:1000,attack:0,defense:0,attackSpeed:0}})
it('deterministic log, seeded target choices, input remains immutable, formula',()=>{
  const a=[unit('a')],b=[unit('b'),unit('c')],before=JSON.stringify([a,b])
  expect(run(a,b)).toEqual(run(a,b))
  expect(JSON.stringify([a,b])).toBe(before)
  expect(mitigatedDamage(100,100,.6)).toBeCloseTo(37.5)
  expect(run(a,b).events.every((e,i,arr)=>i===0||e.tMs>=arr[i-1]!.tMs)).toBe(true)
})
it('damage uses shield first, heal clamps to max, expires shield',()=>{
  const shield:Effect={kind:'shield',target:'self',amount:.15,scale:'maxHp',durationMs:2500}
  const a=unit('a',passive('always',[shield]))
  const b=unit('b',passive('onTick',[{kind:'heal',target:'self',amount:.4,scale:'maxHp'}],{intervalMs:2000}))
  const result=run([a],[b])
  const damage=result.events.filter(e=>e.type==='damage'&&e.targetId==='a')
  expect(damage[0]?.amount).toBe(0)
  expect(damage[0]?.hp).toBe(1000)
  expect(damage[1]?.amount).toBe(50)
  expect(result.events.some(e=>e.type==='heal'&&e.targetId==='b')).toBe(true)
  expect(result.events.filter(e=>e.type==='heal').every(e=>e.hp!<=e.maxHp!)).toBe(true)
})
it('buff and debuff alter damage; onAttack every N and stacked status duration',()=>{
  const a=unit('a',{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'attack',modifier:'attack',amount:.2}]},{trigger:'onAttack',every:2,effects:[{kind:'debuff',target:'target',key:'mark',modifier:'damageTaken',amount:.2,durationMs:1500}]}],ult:[]})
  const r=run([a],[still('b')])
  const dmg=r.events.filter(e=>e.type==='damage'&&e.sourceId==='a')
  expect(dmg[0]?.amount).toBeCloseTo(120)
  expect(dmg[2]?.amount).toBeCloseTo(144)
  expect(r.events.some(e=>e.type==='status-add'&&e.status==='mark'&&e.tMs===2000)).toBe(true)
  expect(r.events.some(e=>e.type==='status-remove'&&e.status==='mark'&&e.tMs===3500)).toBe(true)
})
it('dot stacks at five; repeated applications preserve tick cadence',()=>{
  const a=unit('a',passive('onAttack',[{kind:'dot',target:'target',key:'poison',amount:.1,durationMs:4000,maxStacks:5,intervalMs:1000}]),{stats:{hp:1000,attack:10,defense:0,attackSpeed:10}})
  const r=run([a],[still('b')],2000)
  const statuses=r.events.filter(e=>e.type==='status-add'&&e.status==='poison')
  expect(Math.max(...statuses.map(e=>e.stacks!))).toBe(5)
  expect(r.events.some(e=>e.type==='damage'&&e.cause==='dot'&&e.tMs===1100&&e.amount===5)).toBe(true)
})
it('stun resets timer and prevents attacks and energy gain',()=>{
  const a=unit('a',passive('always',[{kind:'control',target:'frontEnemy',key:'stun',control:'stun',amount:1,durationMs:1500}]))
  const r=run([a],[unit('b')])
  const attacks=r.events.filter(e=>e.type==='attack'&&e.sourceId==='b')
  expect(attacks[0]?.tMs).toBe(2400)
  expect(r.events.filter(e=>e.type==='energy'&&e.targetId==='b'&&e.tMs>0&&e.tMs<1500)).toHaveLength(0)
})
it('blind forces misses and attacks still gain energy',()=>{
  const a=unit('a',passive('always',[{kind:'control',target:'frontEnemy',key:'blind',control:'blind',amount:1,durationMs:4000}]))
  const r=run([a],[unit('b')],1000)
  expect(r.events.find(e=>e.type==='attack'&&e.sourceId==='b')?.missed).toBe(true)
  expect(r.events.some(e=>e.type==='energy'&&e.sourceId==='b'&&e.targetId==='b'&&e.amount===10)).toBe(true)
  expect(r.events.some(e=>e.type==='damage'&&e.sourceId==='b')).toBe(false)
})
it('summon is untargetable, attacks with owner and expires',()=>{
  const a=unit('a',{passive:[],ult:[{kind:'summon',target:'self',key:'turret',durationMs:2000,amount:.4,speedBonus:.1}]},{energy:100})
  const r=run([a],[still('b')],5000)
  expect(r.events.some(e=>e.type==='summon'&&e.status==='turret')).toBe(true)
  expect(r.events.some(e=>e.type==='damage'&&e.cause==='summon'&&e.amount===40)).toBe(true)
  expect(r.events.some(e=>e.type==='status-remove'&&e.status==='turret'&&e.tMs===3000)).toBe(true)
})
it('onHitTaken and onAllyDamaged fire with context, onTick supplies energy',()=>{
  const a=unit('a',passive('onHitTaken',[{kind:'heal',target:'self',amount:.05,scale:'maxHp'}]))
  const c=unit('c',{passive:[{trigger:'onAllyDamaged',effects:[{kind:'heal',target:'target',amount:.03,scale:'maxHp'}]},{trigger:'onTick',intervalMs:1000,effects:[{kind:'buff',target:'self',key:'gift',modifier:'energy',amount:15}]}],ult:[]},{position:'back'})
  const r=run([a,c],[unit('b')])
  expect(r.events.some(e=>e.type==='heal'&&e.sourceId==='a'&&e.amount===50)).toBe(true)
  expect(r.events.some(e=>e.type==='heal'&&e.sourceId==='c'&&e.targetId==='a'&&e.amount===30)).toBe(true)
  expect(r.events.some(e=>e.type==='energy'&&e.sourceId==='c'&&e.amount===15)).toBe(true)
})
it('enemy buff triggers copying with cooldown; cleanse removes a debuff',()=>{
  const buff:Effect={kind:'buff',target:'self',key:'power',modifier:'attack',amount:.2,durationMs:2000}
  const a=unit('a',passive('onTick',[buff],{intervalMs:1000}))
  const b=unit('b',{passive:[{trigger:'onEnemyBuffGained',cooldownMs:3000,effects:[{kind:'buff',target:'self',key:'copy',modifier:'copy',amount:1}]}],ult:[]})
  const r=run([a],[b])
  expect(r.events.filter(e=>e.type==='status-add'&&e.sourceId==='b'&&e.status==='power').map(e=>e.tMs)).toEqual([1000,4000])
  const c=unit('c',{passive:[],ult:[{kind:'buff',target:'self',key:'cleanse',modifier:'cleanse',amount:1}]},{energy:100})
  const d=unit('d',passive('always',[{kind:'debuff',target:'frontEnemy',key:'mark',modifier:'damageTaken',amount:.2,durationMs:5000}]))
  expect(run([c],[d]).events.some(e=>e.type==='status-remove'&&e.status==='mark'&&e.targetId==='c')).toBe(true)
})
it('onTargetDeath fires once from ult with mark count, and energy resets',()=>{
  const a=unit('a',{passive:[{trigger:'always',effects:[{kind:'debuff',target:'frontEnemy',key:'mark',modifier:'damageTaken',amount:.1,stacks:2,maxStacks:5,durationMs:5000}]},{trigger:'onTargetDeath',cause:'ult',effects:[{kind:'damage',target:'allEnemies',amount:.6,perDeathStack:'mark'}]}],ult:[{kind:'damage',target:'target',amount:20}]},{energy:100})
  const b=still('b'),c={...still('c'),position:'back' as const}
  const r=run([a],[b,c],1000)
  expect(r.events.some(e=>e.type==='ult'&&e.sourceId==='a')).toBe(true)
  expect(r.events.some(e=>e.type==='energy'&&e.sourceId==='a'&&e.energy===0&&e.amount===-100)).toBe(true)
  expect(r.events.some(e=>e.type==='death'&&e.targetId==='b')).toBe(true)
  expect(r.events.some(e=>e.type==='damage'&&e.targetId==='c'&&e.amount===120)).toBe(true)
})
it('front protects back, explicit back target bypasses and timeout is 90 seconds',()=>{
  const a=unit('a',{passive:[],ult:[{kind:'damage',target:'backRowEnemy',amount:1}]},{energy:100})
  const b=still('b'),c={...still('c'),position:'back' as const}
  const r=run([a],[b,c])
  expect(r.events.find(e=>e.type==='damage')?.targetId).toBe('c')
  expect(r.events.find(e=>e.type==='attack')?.targetId).toBe('b')
  const timeout=simulateBattle({units:[still('a')]},{units:[still('b')]},0)
  expect(timeout.winner).toBe('timeout');expect(timeout.durationMs).toBe(90000)
  expect(timeout.events.at(-1)?.type).toBe('end')
})
it('faction and neuro multipliers affect all initial stats and star upgrades are absolute',()=>{
  const r=simulateBattle({units:[unit('a'),unit('b'),unit('c')],neuroSync:1.2},{units:[still('d')]},1,short)
  expect(r.events.find(e=>e.tMs===0&&e.targetId==='a')?.maxHp).toBeCloseTo(1320)
  expect(starValue({base:.25,at3:.3},5)).toBe(.3)
  expect(starValue({base:.25,at3:.3,at5:.4},5)).toBe(.4)
})

it('shield damage multiplier is checked anew before each hit',()=>{
  const bonus:Effect={kind:'buff',target:'self',key:'shield-damage',modifier:'shieldDamage',amount:.30}
  const a=unit('a',passive('always',[bonus]))
  const b={...still('b'),skills:passive('always',[{kind:'shield',target:'self',amount:.10,scale:'maxHp'}])}
  const hits=run([a],[b],2000).events.filter(e=>e.type==='damage'&&e.sourceId==='a')
  expect(hits[0]?.amount).toBeCloseTo(30)
  expect(hits[1]?.amount).toBeCloseTo(100)
})
it('random distinct targets are unique, exhaust the live pool and reuse a group',()=>{
  const target={randomDistinctEnemies:{base:3,first:4},group:'chain'}
  const skills:SkillSet={passive:[],ult:[{kind:'damage',target,amount:.1},{kind:'debuff',target,key:'slow',modifier:'attackSpeed',amount:-.25,durationMs:3000}]}
  for(const [stars,count,expected] of [[1,5,3],[3,5,4],[3,2,2]] as const){
    const a=unit('a',skills,{energy:100,stars,rarity:'SR'})
    const result=run([a],Array.from({length:count},(_,i)=>still('b'+i)),1000)
    const hit=result.events.filter(e=>e.type==='damage'&&e.sourceId==='a').map(e=>e.targetId)
    const slowed=result.events.filter(e=>e.type==='status-add'&&e.status==='slow').map(e=>e.targetId)
    expect(hit).toHaveLength(expected)
    expect(new Set(hit).size).toBe(expected)
    expect(slowed).toEqual(hit)
  }
})
it('onAttacked debuffs attacker on shield-only hit, unlike onHitTaken',()=>{
  const a=unit('a')
  const b={...still('b'),skills:{passive:[
    {trigger:'always',effects:[{kind:'shield',target:'self',amount:.5,scale:'maxHp'}]},
    {trigger:'onAttacked',effects:[{kind:'debuff',target:'attacker',key:'weaken',modifier:'attack',amount:-.1,durationMs:3000}]},
    {trigger:'onHitTaken',effects:[{kind:'buff',target:'self',key:'hit',modifier:'defense',amount:.1}]}
  ],ult:[]} satisfies SkillSet}
  const log=run([a],[b],1000).events
  expect(log.find(e=>e.type==='damage')?.amount).toBe(0)
  expect(log.find(e=>e.status==='weaken')).toMatchObject({targetId:'a',sourceId:'b',expiresAtMs:4000})
  expect(log.some(e=>e.status==='hit')).toBe(false)
})
it('onAttack every N uses rarity-specific star thresholds',()=>{
  const skills=passive('onAttack',[{kind:'control',target:'target',key:'stun',control:'stun',amount:1,durationMs:500}],{every:{base:4,first:3}})
  for(const [stars,time] of [[1,4000],[2,3000],[3,3000]] as const){
    const events=run([unit('a',skills,{stars,rarity:'R'})],[still('b')],4000).events
    expect(events.find(e=>e.status==='stun'&&e.type==='status-add')?.tMs).toBe(time)
  }
})
it('frontRowAllies shields both front slots including the caster, not back row',()=>{
  const a=unit('a',{passive:[],ult:[{kind:'shield',target:'frontRowAllies',amount:.2,scale:'maxHp',durationMs:4000}]},{energy:100})
  const log=run([a,still('b'),{...still('c'),position:'back'}],[still('d')],1000).events
  expect(log.filter(e=>e.type==='shield'&&e.sourceId==='a').map(e=>e.targetId)).toEqual(['a','b'])
})
it('lowestEnergyAlly count and positional tie-break are deterministic and exclude caster',()=>{
  for(const target of ['lowestEnergyAlly',{lowestEnergyAlly:2}] as const){
    const a=unit('a',passive('always',[{kind:'buff',target,key:'gift',modifier:'energy',amount:5}]),{position:'back'})
    const result=run([a,{...still('back'),position:'back'},still('front'),{...still('high'),energy:20}],[still('d')],100)
    const gifts=result.events.filter(e=>e.type==='energy'&&e.sourceId==='a'&&e.amount===5).map(e=>e.targetId)
    expect(gifts).toEqual(typeof target==='string'?['front']:['front','back'])
  }
})
it('first and second upgrades open at the reachable stars of each rarity',()=>{
  const val={base:1,first:2,second:3}
  expect([1,2,3].map(s=>starValue(val,s,'R'))).toEqual([1,2,3])
  expect([1,2,3,4].map(s=>starValue(val,s,'SR'))).toEqual([1,1,2,3])
  expect([1,2,3,4,5].map(s=>starValue(val,s,'SSR'))).toEqual([1,1,2,2,3])
  expect([1,2,3,4,5].map(s=>starValue(val,s))).toEqual([1,1,2,2,3])
})

it('onAttacked also fires on a lethal direct hit',()=>{
  const defender={...still('b'),stats:{hp:50,attack:0,defense:0,attackSpeed:0},skills:passive('onAttacked',[{kind:'debuff',target:'attacker',key:'last-hit',modifier:'attack',amount:-.1,durationMs:3000}])}
  const log=run([unit('a')],[defender],1000).events
  expect(log.find(e=>e.type==='status-add'&&e.status==='last-hit')).toMatchObject({sourceId:'b',targetId:'a'})
  expect(log.some(e=>e.type==='death'&&e.targetId==='b')).toBe(true)
})

it('optional injections preserve old logs and do not alter the prefix before their tick',()=>{
  const a={units:[unit('a'),{...still('c'),position:'back' as const}]}
  const b={units:[unit('b')]}
  const normal=simulateBattle(a,b,42,short)
  expect(JSON.stringify(simulateBattle(a,b,42,short,[]))).toBe(JSON.stringify(normal))
  const tMs=short.tickMs*15
  const injected=simulateBattle(a,b,42,short,[{tMs,amount:12}])
  expect(injected.events.filter(e=>e.tMs<tMs)).toEqual(normal.events.filter(e=>e.tMs<tMs))
  expect(injected.events.filter(e=>e.tMs===tMs).slice(0,2).map(e=>[e.type,e.targetId,e.amount])).toEqual([['energy','a',12],['energy','c',12]])
  expect(simulateBattle(a,b,42,short,[{tMs,amount:12}])).toEqual(injected)
})
it('injections use the normal energy ceiling and affect only living allies',()=>{
  const a={units:[{...still('a'),energy:95},still('c')]}
  const b={units:[still('b')]}
  const tMs=short.tickMs
  const r=simulateBattle(a,b,42,short,[{tMs,amount:100},{tMs:tMs*2,amount:20}])
  expect(r.events.filter(e=>e.type==='energy'&&e.tMs>0).map(e=>[e.targetId,e.amount,e.energy])).toEqual([['a',5,100],['c',100,100]])
})

it('applies all board effects in tile order before normal actions and preserves the earlier log',()=>{
  const a=[unit('a'),still('ally')],b=[unit('b')]
  const tMs=1100,base=run(a,b)
  const result=simulateBattle({units:a},{units:b},42,short,[],[
    {tMs,kind:'strike',amount:15},{tMs,kind:'heal',amount:3},{tMs,kind:'shield',amount:30},
    {tMs,kind:'rage',amount:25},{tMs,kind:'energy',amount:10},
  ])
  expect(result.events.filter(e=>e.tMs<tMs)).toEqual(base.events.filter(e=>e.tMs<tMs))
  const effects=result.events.filter(e=>e.tMs===tMs)
  expect(effects.filter(e=>e.type==='energy').map(e=>e.amount)).toEqual([10,10])
  expect(effects.filter(e=>e.boardEffect).map(e=>e.boardEffect)).toEqual(['rage','rage','shield','shield','heal','strike'])
  expect(effects.find(e=>e.boardEffect==='shield')?.shield).toBeCloseTo(300)
  expect(effects.find(e=>e.boardEffect==='heal')).toMatchObject({targetId:'ally',amount:30})
  expect(effects.find(e=>e.boardEffect==='strike')).toMatchObject({targetId:'b',amount:150})
  expect(result.events.find(e=>e.tMs>tMs&&e.cause==='attack'&&e.sourceId==='a')?.amount).toBeCloseTo(125)
})

it('board strike consumes shield and can kill without incoming, death or damage-energy reactions',()=>{
  const b=unit('b',{ult:[],passive:[
    {trigger:'always',effects:[{kind:'shield',target:'self',amount:.06,scale:'maxHp'}]},
    {trigger:'onAttacked',effects:[{kind:'shield',target:'self',amount:.5,scale:'maxHp'}]},
  ]},{stats:{hp:1000,attack:0,defense:800,attackSpeed:0}})
  const a=unit('a',passive('onTargetDeath',[{kind:'shield',target:'self',amount:1,scale:'maxHp'}]),{stats:{hp:1000,attack:0,defense:0,attackSpeed:0}})
  const effects=Array.from({length:8},(_,i)=>({tMs:100+i*100,kind:'strike' as const,amount:15}))
  const result=simulateBattle({units:[a]},{units:[b]},42,short,[],effects)
  expect(result.events.find(e=>e.type==='shield'&&e.tMs===100)?.amount).toBe(-60)
  expect(result.events.find(e=>e.boardEffect==='strike')?.amount).toBe(90)
  expect(result.events.filter(e=>e.tMs>0&&(e.type==='energy'||e.type==='status-add'))).toEqual([])
  expect(result.events.find(e=>e.type==='death')).toMatchObject({tMs:800,targetId:'b'})
  expect(result.winner).toBe('A')
  expect(result.durationMs).toBe(800)
})

it('board healing never brings back a fallen ally',()=>{
  const ally={...still('ally'),position:'back' as const}
  const fragile=unit('fragile',empty,{stats:{hp:10,attack:0,defense:0,attackSpeed:0}})
  const result=simulateBattle({units:[fragile,ally]},{units:[unit('b')]},42,short,[],
    [{tMs:1100,kind:'heal',amount:30},{tMs:2100,kind:'heal',amount:30}])
  expect(result.events.find(e=>e.type==='death')).toMatchObject({targetId:'fragile',tMs:1000})
  expect(result.events.filter(e=>e.boardEffect==='heal').map(e=>e.targetId)).toEqual(['ally'])
  expect(simulateBattle({units:[fragile,ally]},{units:[unit('b')]},42,short,[],[])).toEqual(run([fragile,ally],[unit('b')]))
})
