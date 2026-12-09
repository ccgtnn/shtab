import { expect,it } from 'vitest'
import { defaultBattleRules,next,type BattleUnitInput,type SkillSet,type Effect } from '../core'
import { simulateBattle } from '../engines'
import { heroCatalog,upcomingHeroes,economyConfig,heroDefinition,battleUnit } from './index'
import { normalizeBattleSpeed } from './battle-tempo'
const config={...economyConfig,heroes:{...economyConfig.heroes,catalog:[...heroCatalog,...upcomingHeroes].filter(hero=>hero.faction!=='beyond')}}
const empty:SkillSet={passive:[],ult:[]}
const stats=(hp=10000,attack=0,speed=0)=>({hp,attack,defense:0,attackSpeed:speed})
const unit=(id:string,hero?:string,overrides:Partial<BattleUnitInput>={}):BattleUnitInput=>({id,faction:'aurora',position:'front',stars:1,rarity:'SSR',stats:stats(10000,100,1),skills:hero?heroDefinition(hero,config)!.skills!:empty,...overrides})
const rules={...defaultBattleRules,attackEnergy:0,faction:{...defaultBattleRules.faction,minCount:99,fullCount:99}}
const run=(a:BattleUnitInput[],b:BattleUnitInput[],limitMs=4100,board:Parameters<typeof simulateBattle>[5]=[])=>simulateBattle({units:a},{units:b},42,{...rules,limitMs},[],board)
const always=(effects:Effect[]):SkillSet=>({passive:[{trigger:'always',effects}],ult:[]})
it('Dina snapshots attack for independent bombs, ignores stun and stuns only on a full upgraded explosion',()=>{
 const d=unit('d','dina',{energy:100,stars:5,stats:stats(1e6,100,10)})
 d.skills={...d.skills,passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'attack',modifier:'attack',amount:1,durationMs:200}]},{trigger:'onTick',intervalMs:200,effects:[{kind:'buff',target:'self',key:'energy',modifier:'energy',amount:100}]}]}
 const result=run([d],[unit('target',undefined,{stats:stats(1e8)})],3400)
 const planted=result.events.filter(e=>e.type==='status-add'&&e.status?.startsWith('bomb:'))
 expect(planted.length).toBeGreaterThan(1)
 const first=result.events.find(e=>e.type==='damage'&&e.cause==='ult')!
 expect(first.tMs).toBe(3100);expect(first.amount).toBeCloseTo(540)
 expect(result.events.some(e=>e.type==='damage'&&e.cause==='ult'&&e.tMs===3200&&Math.abs(e.amount!-270)<1e-6)).toBe(true)
 expect(result.events.find(e=>e.status==='bomb-stun'&&e.type==='status-add')?.expiresAtMs).toBe(3600)
 const stunned=unit('d','dina',{energy:100,stats:stats(1e6,100,10)})
 stunned.skills={...stunned.skills,passive:[{trigger:'onTick',intervalMs:200,effects:[{kind:'control',target:'self',key:'stun',control:'stun',amount:1,durationMs:5000}]}]}
 expect(run([stunned],[unit('target',undefined,{stats:stats(1e8)})],3200).events.find(e=>e.cause==='ult')?.tMs).toBe(3100)
})
it('Dina pauses bombs during exile and applies one half explosion on death before deciding victory or a mutual timeout',()=>{
 const d=unit('d','dina',{energy:100,stars:5,stats:stats(1000,100,10)})
 const caster=unit('v','vespera',{energy:100,stats:stats(1e6,0,1)})
 const result=run([d,unit('ally',undefined,{position:'back',stats:stats(1e6)})],[caster,unit('other',undefined,{stats:stats(1e6)})],5700)
 expect(result.events.find(e=>e.type==='damage'&&e.cause==='ult'&&e.sourceId==='d')?.tMs).toBe(5600)
 const killer=unit('killer',undefined,{stats:stats(100,10000,1)})
 const dying={...d,skills:{...d.skills,passive:[{trigger:'onTick' as const,intervalMs:200,effects:[{kind:'control' as const,target:'self' as const,key:'stop',control:'stun' as const,amount:1,durationMs:5000}]}]}}
 const both=run([dying],[killer],2000)
 expect(both.winner).toBe('timeout');expect(both.durationMs).toBe(1000)
 expect(both.events.filter(e=>e.cause==='ult'&&e.sourceId==='d')).toHaveLength(1)
 expect(both.events.some(e=>e.status==='bomb-stun')).toBe(false)
 const ally=run([dying,unit('ally',undefined,{position:'back',stats:stats(1e6)})],[killer],2000)
 expect(ally.winner).toBe('A');expect(ally.durationMs).toBe(1000)
})
it('Dina throws a firecracker at two distinct enemies on her fourth attack',()=>{
 const result=run([unit('d','dina',{stats:stats(1e6,100,1)})],[unit('a',undefined,{stats:stats(1e6)}),unit('b',undefined,{stats:stats(1e6)}),unit('c',undefined,{stats:stats(1e6)})],4100)
 const effects=result.events.filter(e=>e.cause==='effect'&&e.sourceId==='d')
 expect(effects).toHaveLength(2);expect(new Set(effects.map(e=>e.targetId)).size).toBe(2)
 expect(effects.every(e=>e.tMs===4000&&e.amount===35)).toBe(true)
})
it('Jun pierces only connected front-row attacks, including kills, with no back-row fallback',()=>{
 const j=unit('j','jun',{stats:stats(1e6,100,1)})
 const result=run([j],[unit('front',undefined,{stats:stats(50)}),unit('back',undefined,{position:'back',stats:stats(1e6)})],2100)
 expect(result.events.filter(e=>e.cause==='effect').map(e=>[e.targetId,e.amount,e.tMs])).toEqual([['back',35,1000]])
 const blind={...j,skills:{...j.skills,passive:[...j.skills.passive,{trigger:'always' as const,effects:[{kind:'control' as const,target:'self' as const,key:'blind',control:'blind' as const,amount:1}]}]}}
 expect(run([blind],[unit('front',undefined,{stats:stats(1e6)}),unit('back',undefined,{position:'back',stats:stats(1e6)})],1100).events.some(e=>e.cause==='effect')).toBe(false)
 expect(run([j],[unit('front',undefined,{stats:stats(1e6)})],1100).events.some(e=>e.cause==='effect')).toBe(false)
})
it('Jun never double-hits her selected back-row ult target with the area portion',()=>{
 const back=unit('taunter',undefined,{position:'back',stats:stats(1e6),skills:always([{kind:'control',target:'allEnemies',key:'taunt',control:'taunt',amount:1,durationMs:5000}])})
 const result=run([unit('j','jun',{energy:100,stars:5,stats:stats(1e6,100,1)})],[unit('front',undefined,{stats:stats(1e6)}),back,unit('other',undefined,{position:'back',stats:stats(1e6)})],1100)
 expect(result.events.filter(e=>e.cause==='ult').map(e=>[e.targetId,e.amount])).toEqual([['taunter',240],['other',170]])
})
it('Bastia triggers once per other surviving ally strictly below the threshold, while alive and available',()=>{
 const b=unit('b','bastia',{position:'back',stats:stats(1e6)})
 const result=run([unit('ally',undefined,{stats:stats(1000)}),b],[unit('enemy',undefined,{stats:stats(1e6,700,1),skills:{passive:[{trigger:'onTick',intervalMs:1100,effects:[{kind:'buff',target:'self',key:'weaken',modifier:'attack',amount:-.9,durationMs:10000}]}],ult:[]}})],3100)
 expect(result.events.filter(e=>e.type==='shield'&&e.sourceId==='b')).toHaveLength(1)
 expect(result.events.find(e=>e.type==='shield'&&e.sourceId==='b')?.tMs).toBe(2000) // Exactly 30% on first hit is not below.
 const lethal=run([unit('ally',undefined,{stats:stats(1000)}),b],[unit('enemy',undefined,{stats:stats(1e6,2000,1)})],1100)
 expect(lethal.events.some(e=>e.type==='shield'&&e.sourceId==='b')).toBe(false)
 const ghost=run([unit('ally',undefined,{stats:stats(1000,0)}),{...b,stats:stats(1e6,100)}],[unit('v','vespera',{energy:100,stats:stats(1e6,0,10)}),unit('enemy',undefined,{stats:stats(1e6,800,1)})],1100)
 expect(ghost.events.some(e=>e.type==='shield'&&e.sourceId==='b')).toBe(false)
})
it('Bastia upgrades the threshold/shield and shields herself plus the weakest other ally on ult',()=>{
 const result=run([unit('ally',undefined,{stats:stats(1000)}),unit('b','bastia',{position:'back',stars:5,energy:100,stats:stats(2000,0,.5)})],[unit('enemy',undefined,{stats:stats(1e6,650,1),skills:{passive:[{trigger:'onTick',intervalMs:1100,effects:[{kind:'control',target:'self',key:'stop',control:'stun',amount:1,durationMs:5000}]}],ult:[]}})],2100)
 expect(result.events.find(e=>e.type==='shield'&&e.sourceId==='b')?.amount).toBe(220)
 const atUlt=result.events.filter(e=>e.type==='shield'&&e.sourceId==='b'&&e.tMs===2000)
 expect(atUlt.map(e=>[e.targetId,e.shield])).toEqual([['b',500],['ally',250]])
 expect(result.events.some(e=>e.type==='status-add'&&e.status==='bastia-guard')).toBe(true)
})
it('Khrony cleanses the lowest-HP eligible ally, ignoring a healthier clean candidate',()=>{
 const curse=always([{kind:'debuff',target:'self',key:'curse',modifier:'attack',amount:-.1,durationMs:10000},{kind:'damage',target:'self',scale:'maxHp',amount:.5}])
 const result=run([unit('k','khrony',{stats:stats(1e6)}),unit('cursed',undefined,{stats:stats(1000),skills:curse}),unit('clean',undefined,{stats:stats(100),skills:always([{kind:'damage',target:'self',scale:'maxHp',amount:.9}])})],[unit('target',undefined,{stats:stats(1e6)})],6100)
 expect(result.events.find(e=>e.type==='status-remove'&&e.status==='curse')?.targetId).toBe('cursed')
 expect(result.events.find(e=>e.type==='status-remove'&&e.status==='curse')?.tMs).toBe(6000)
})
it('Khrony rewinds real losses including debt with a cap, window and one-use history, under Neris healing rules',()=>{
 const k=unit('k','khrony',{position:'back',energy:100,stats:stats(1e6,0,.5)})
 const g=unit('g','gekla',{stats:stats(1000)})
 const enemy=unit('enemy',undefined,{stats:stats(1e6,500,10),skills:{passive:[{trigger:'onTick',intervalMs:200,effects:[{kind:'control',target:'self',key:'stop',control:'stun',amount:1,durationMs:10000}]}],ult:[]}})
 const result=run([g,k],[enemy],2100)
 expect(result.events.find(e=>e.type==='heal'&&e.targetId==='g')?.amount).toBeCloseTo((300+40)*.6)
 const high=unit('g',undefined,{stats:stats(1000),skills:always([{kind:'damage',target:'self',scale:'maxHp',amount:.8}])})
 const fast=unit('k','khrony',{energy:100,stats:stats(1e6,0,10)})
 fast.skills={...fast.skills,passive:[{trigger:'onTick',intervalMs:200,effects:[{kind:'buff',target:'self',key:'energy',modifier:'energy',amount:100}]}]}
 const capped=run([high,fast],[unit('target',undefined,{stats:stats(1e6)})],500)
 expect(capped.events.filter(e=>e.type==='heal'&&e.targetId==='g').map(e=>e.amount)).toEqual([350])
 const cursed={...high,skills:always([{kind:'damage',target:'self',scale:'maxHp',amount:.5},{kind:'debuff',target:'self',key:'curse',modifier:'healingReceived',amount:-.5}])}
 expect(run([cursed,fast],[unit('target',undefined,{stats:stats(1e6)})],200).events.find(e=>e.type==='heal'&&e.targetId==='g')?.amount).toBe(150)
})
it('Khrony rejects expired losses, upgrades the window/fraction and obeys healing reversal',()=>{
 const ally=unit('ally',undefined,{stats:stats(1000),skills:always([{kind:'damage',target:'self',scale:'maxHp',amount:.2}])})
 const other=unit('enemy',undefined,{stats:stats(1e6)})
 expect(run([ally,unit('k','khrony',{energy:100,stats:stats(1e6,0,.25)})],[other],4100).events.some(e=>e.type==='heal')).toBe(false)
 const extended=run([ally,unit('k','khrony',{energy:100,stars:5,stats:stats(1e6,0,.25)})],[other],4100)
 expect(extended.events.find(e=>e.type==='heal'&&e.targetId==='ally')?.amount).toBe(150)
 const reverse={...ally,skills:always([{kind:'damage',target:'self',scale:'maxHp',amount:.2},{kind:'debuff',target:'self',key:'reverse',modifier:'reverseHealing',amount:.6,healingDamageCap:.12}])}
 expect(run([reverse,unit('k','khrony',{energy:100,stats:stats(1e6,0,1)})],[other],1100).events.find(e=>e.cause==='healing-reversal')?.amount).toBe(72)
})
it('Mirazh ignores a direct hit before redirection and all target responses, grants energy once and does not stack illusions',()=>{
 const m=unit('m','mirazh',{stars:5,stats:stats(1000,0,0)})
 m.skills={...m.skills,passive:[...m.skills.passive,{trigger:'always',effects:[{kind:'illusion',target:'self',amount:1,durationMs:6000,energyOnBlock:10}]},{trigger:'onAttacked',effects:[{kind:'buff',target:'self',key:'reaction',modifier:'attack',amount:1}]}]}
 const guard=unit('guard',undefined,{position:'back',stats:stats(10000),skills:always([{kind:'buff',target:'self',key:'guard',modifier:'redirect',amount:.5}])})
 const result=run([m,guard],[unit('enemy',undefined,{stats:stats(1e6,100,1)})],2100)
 expect(result.events.filter(e=>e.type==='status-remove'&&e.status==='illusion'&&e.tMs>0)).toHaveLength(1)
 expect(result.events.some(e=>e.type==='damage'&&e.tMs===1000)).toBe(false)
 expect(result.events.find(e=>e.type==='energy'&&e.targetId==='m'&&e.amount===10)?.tMs).toBe(1000)
 expect(result.events.filter(e=>e.status==='reaction'&&e.type==='status-add').map(e=>e.tMs)).toEqual([2000])
})
it('Mirazh illusions do not block dot/debt/healing reversal/tiles and Sola can dispel them',()=>{
 const m=unit('m','mirazh',{stats:stats(1000,0,0),skills:{...heroDefinition('mirazh',config)!.skills!,passive:[...heroDefinition('mirazh',config)!.skills!.passive,{trigger:'always',effects:[{kind:'dot',target:'self',key:'poison',amount:1,intervalMs:1000,durationMs:3000}]}]}})
 m.stats.attack=10
 const dot=run([m],[unit('target',undefined,{stats:stats(1e6)})],1100)
 expect(dot.events.find(e=>e.cause==='dot')?.amount).toBe(10)
 expect(dot.events.some(e=>e.status==='illusion'&&e.type==='status-remove')).toBe(false)
 const tiles=run([unit('target',undefined,{stats:stats(1e6)})],[m],1100,[{tMs:1000,kind:'strike',amount:10}])
 expect(tiles.events.find(e=>e.cause==='board')?.amount).toBe(100)
 const dispel=run([m],[unit('s','sola',{energy:100,stats:stats(1e6,100,1)})],1100)
 expect(dispel.events.some(e=>e.status==='illusion'&&e.type==='status-remove')).toBe(true)
 expect(dispel.events.find(e=>e.cause==='ult')?.amount).toBeCloseTo(110)
 const debtUnit=unit('m','mirazh',{stats:stats(1000),skills:{...heroDefinition('mirazh',config)!.skills!,passive:[...heroDefinition('mirazh',config)!.skills!.passive,{trigger:'always',effects:[{kind:'deferDamage',target:'self',key:'debt',amount:.4,intervalMs:1000,ticks:5}]}]}})
 const debt=run([unit('target',undefined,{stats:stats(1e6)})],[debtUnit],2100,[{tMs:1000,kind:'strike',amount:20}])
 expect(debt.events.some(e=>e.cause==='debt'&&e.amount===16)).toBe(true)
 expect(debt.events.some(e=>e.type==='status-remove'&&e.status==='illusion')).toBe(false)
 const reversed=unit('m','mirazh',{stats:stats(1000),skills:{passive:[...heroDefinition('mirazh',config)!.skills!.passive,{trigger:'always',effects:[{kind:'debuff',target:'self',key:'reverse',modifier:'reverseHealing',amount:.6,healingDamageCap:.12}]},{trigger:'onTick',intervalMs:1000,effects:[{kind:'heal',target:'self',amount:1,scale:'maxHp'}]}],ult:[]}})
 expect(run([reversed],[unit('target',undefined,{stats:stats(1e6)})],1100).events.find(e=>e.cause==='healing-reversal')?.amount).toBe(120)
 const shield=unit('target',undefined,{stats:stats(1000,100),skills:always([{kind:'shield',target:'self',scale:'maxHp',amount:.1,durationMs:5000,shieldBurst:{fraction:1,cap:2}}])})
 expect(run([shield],[unit('m','mirazh',{stats:stats(1000,100,1)})],1100).events.find(e=>e.cause==='shield-burst')?.amount).toBe(100)

})
it('Lu caps dodge at 60%, rolls only eligible attacks and counters without counter chains',()=>{
 const lu=(id:string)=>{const u=unit(id,'lu',{stats:stats(1e6,100,10)});u.skills={...u.skills,passive:[...u.skills.passive,{trigger:'always',effects:[{kind:'buff',target:'self',key:'boost',modifier:'dodge',amount:1}]}]};return u}
 const a=lu('a'),b=lu('b'),before=JSON.stringify([a,b])
 const result=run([a],[b],4100)
 const counters=result.events.filter(e=>e.cause==='counter')
 expect(counters.length).toBeGreaterThan(0)
 expect(counters.every(e=>Math.abs(e.amount!-110)<1e-6)).toBe(true)
 expect(counters.length).toBeLessThanOrEqual(result.events.filter(e=>e.type==='attack').length)
 expect(run([a],[b],4100)).toEqual(result)
 expect(JSON.stringify([a,b])).toBe(before)
 const stunned=lu('b');stunned.skills={...stunned.skills,passive:[...stunned.skills.passive,{trigger:'always',effects:[{kind:'control',target:'self',key:'stun',control:'stun',amount:1,durationMs:5000}]}]}
 expect(run([unit('a',undefined,{stats:stats(1e6,100,10)})],[stunned],1100).events.some(e=>e.cause==='counter')).toBe(false)
})
it('Lu delivers exactly three ult hits and a timed dodge buff',()=>{
 const result=run([unit('l','lu',{energy:100,stars:5})],[unit('target',undefined,{stats:stats(1e6)})],1100)
 expect(result.events.filter(e=>e.cause==='ult').map(e=>e.amount)).toEqual([100,100,100])
 expect(result.events.find(e=>e.type==='status-add'&&e.status==='evasion-ult')?.expiresAtMs).toBe(5000)
})
it('runs 100 deterministic random battles from 40 heroes with finite events and HP within bounds',()=>{
 expect(config.heroes.catalog).toHaveLength(40)
 let rng=20261208
 const draw=()=>{const d=next(rng);rng=d.nextState;return d.value}
 const ids=config.heroes.catalog.map(h=>h.id)
 for(let n=0;n<100;n++){
  const shuffled=[...ids];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(draw()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!]}
  const team=(offset:number,side:string)=>shuffled.slice(offset,offset+5).map((id,i)=>battleUnit(id,30,1,side+i,config))
  const {teamA,teamB}=normalizeBattleSpeed(team(0,'A'),team(5,'B'),config)
  for(const event of simulateBattle({units:teamA},{units:teamB},rng).events){
   for(const value of Object.values(event))if(typeof value==='number')expect(Number.isFinite(value)).toBe(true)
   if(event.hp!==undefined){expect(event.hp).toBeGreaterThanOrEqual(0);expect(event.hp).toBeLessThanOrEqual(event.maxHp!)}
  }
 }
},20000)
