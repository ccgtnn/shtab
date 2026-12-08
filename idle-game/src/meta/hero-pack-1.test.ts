import { expect,it } from 'vitest'
import { defaultBattleRules,next,type BattleUnitInput,type SkillSet } from '../core'
import { simulateBattle } from '../engines'
import { heroCatalog,upcomingHeroes } from './hero-catalog'
import { battleUnit } from './battle'
import { normalizeBattleSpeed } from './battle-tempo'
import { heroDefinition } from './heroes'
import { economyConfig } from './economy/config'
const config={...economyConfig,heroes:{...economyConfig.heroes,catalog:[...heroCatalog,...upcomingHeroes.slice(0,6)]}}
const empty:SkillSet={passive:[],ult:[]}
const stats=(hp=10000,attack=0,attackSpeed=0)=>({hp,attack,defense:0,attackSpeed})
const unit=(id:string,heroId?:string,overrides:Partial<BattleUnitInput>={}):BattleUnitInput=>({id,faction:'aurora',position:'front',stats:stats(10000,100,1),stars:1,rarity:'SSR',skills:heroId?heroDefinition(heroId,config)!.skills!:empty,...overrides})
const run=(a:BattleUnitInput[],b:BattleUnitInput[],limitMs=4100,board:Parameters<typeof simulateBattle>[5]=[])=>simulateBattle({units:a},{units:b},42,{...defaultBattleRules,attackEnergy:0,limitMs,faction:{...defaultBattleRules.faction,minCount:99,fullCount:99}},[],board)
const freezeAfter=(at:number):SkillSet=>({passive:[{trigger:'onTick',intervalMs:at,effects:[{kind:'control',target:'self',key:'stop',control:'stun',amount:1,durationMs:10000}]}],ult:[]})
it('Talia counts current allied shields, applies her shield first and caps both extra damage amounts',()=>{
 const shield=unit('ally',undefined,{stats:stats(),skills:{passive:[{trigger:'always',effects:[{kind:'shield',target:'self',scale:'maxHp',amount:5}]}],ult:[]}})
 const a=[unit('t','talia',{stats:stats(1000,100,1),energy:100}),shield],b=[unit('target',undefined,{stats:stats(1e6)})]
 const before=JSON.stringify([a,b]),result=run(a,b,2100)
 expect(result.events.find(e=>e.type==='shield'&&e.sourceId==='t')?.amount).toBe(120)
 expect(result.events.find(e=>e.cause==='ult'&&e.sourceId==='t')?.amount).toBe(430)
 expect(result.events.find(e=>e.cause==='effect'&&e.sourceId==='t')?.amount).toBe(100)
 expect(JSON.stringify([a,b])).toBe(before)
 const plain=run([unit('t','talia',{stats:stats(1000,100,1)}),{...shield,stats:stats(1000),skills:{passive:[{trigger:'always',effects:[{kind:'shield',target:'self',scale:'maxHp',amount:.5}]}],ult:[]}}],b,1100)
 expect(plain.events.find(e=>e.cause==='effect'&&e.sourceId==='t')?.amount).toBe(40)
})
it('Talia never spills a killing-attack proc onto another enemy',()=>{
 const shields:SkillSet={passive:[{trigger:'always',effects:[{kind:'shield',target:'self',scale:'maxHp',amount:1}]}],ult:[]}
 const result=run([unit('t','talia',{stats:stats(1000,100,1),skills:{...heroDefinition('talia',config)!.skills!,passive:[...heroDefinition('talia',config)!.skills!.passive,...shields.passive]}})],[unit('weak',undefined,{stats:stats(50)}),unit('back',undefined,{position:'back',stats:stats(1000)})],1100)
 expect(result.events.find(e=>e.type==='death')?.targetId).toBe('weak')
 expect(result.events.some(e=>e.type==='damage'&&e.sourceId==='t'&&e.targetId==='back')).toBe(false)
})
it('Deya selects the lowest back-row HP ratio, amplifies back-row damage, focuses attacks and yields to taunt',()=>{
 const taunt=unit('front',undefined,{stats:stats(1e6),skills:{passive:[{trigger:'onTick',intervalMs:1500,effects:[{kind:'control',target:'allEnemies',key:'taunt',control:'taunt',amount:1,durationMs:3000}]}],ult:[]}})
 const hurt:SkillSet={passive:[{trigger:'always',effects:[{kind:'damage',target:'self',scale:'maxHp',amount:.5}]}],ult:[]}
 const result=run([unit('d','deya',{energy:100,stars:3,stats:stats(1e6,100,10)}),unit('ally',undefined,{stats:stats(1e6,100,1)})],[taunt,unit('low',undefined,{position:'back',stats:stats(1e6),skills:hurt}),unit('back',undefined,{position:'back',stats:stats(1e6)})],2100,[{tMs:1100,kind:'strike',amount:1}])
 expect(result.events.find(e=>e.cause==='board'&&e.targetId==='low')?.amount).toBeCloseTo(11500)
 expect(result.events.find(e=>e.cause==='ult'&&e.sourceId==='d')?.amount).toBe(144)
 expect(result.events.find(e=>e.status==='focus-mark'&&e.type==='status-add')?.targetId).toBe('low')
 expect(result.events.filter(e=>e.type==='attack'&&e.sourceId==='ally').map(e=>e.targetId)).toEqual(['low','front'])
 expect(result.events.find(e=>e.type==='damage'&&e.sourceId==='ally'&&e.tMs===1000)?.amount).toBeCloseTo(115)
})
it.each(['death','exile'] as const)('Deya loses the focus mark on target %s',cause=>{
 const helper=cause==='exile'?unit('v','vespera',{energy:100,stats:stats(1e6,0,.5)}):unit('killer',undefined,{stats:stats(1e6,1e6,.5)})
 const result=run([unit('d','deya',{energy:100,stats:stats(1e6,1,1)}),helper],[unit('front',undefined,{stats:stats(1e6)}),unit('marked',undefined,{position:'back',stats:stats(1000,100,0)})],2100)
 expect(result.events.some(e=>e.type==='status-add'&&e.status==='focus-mark'&&e.targetId==='marked')).toBe(true)
 expect(result.events.some(e=>e.type==='status-remove'&&e.status==='focus-mark'&&e.targetId==='marked'&&e.tMs===2000)).toBe(true)
})
it.each([1,5])('Sola dispels fresh temporary buffs/shields, gains energy per removal and suppresses shield bursts at %s stars',stars=>{
 const protectedUnit=unit('protected',undefined,{stats:stats(),skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'permanent',modifier:'attack',amount:0},{kind:'buff',target:'self',key:'temporary',modifier:'attack',amount:0,durationMs:5000},{kind:'shield',target:'self',scale:'maxHp',amount:.5,durationMs:5000,shieldBurst:{fraction:1,cap:2}}]}],ult:[]}})
 const permanentOnly=unit('bare',undefined,{position:'back',stats:stats(),skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'permanent',modifier:'attack',amount:0}]}],ult:[]}})
 const result=run([unit('s','sola',{energy:100,stars}),unit('ally',undefined,{stats:stats(1e6,100,2)})],[protectedUnit,permanentOnly],1100)
 expect(result.events.filter(e=>e.type==='energy'&&e.targetId==='s'&&e.amount===10)).toHaveLength(stars===5?2:1)
 expect(result.events.some(e=>e.cause==='shield-burst')).toBe(false)
 expect(result.events.some(e=>e.type==='status-remove'&&e.status==='permanent')).toBe(false)
 expect(result.events.find(e=>e.cause==='ult'&&e.sourceId==='s'&&e.targetId==='protected')?.amount).toBeCloseTo(stars===5?140:110)
 expect(result.events.find(e=>e.cause==='ult'&&e.sourceId==='s'&&e.targetId==='bare')?.amount).toBeCloseTo(stars===5?180:150)
})
it('Sola treats a refreshed buff as newer than a later array slot',()=>{
 const enemy=unit('target',undefined,{stats:stats(),skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'fresh',modifier:'attack',amount:0,durationMs:5000},{kind:'shield',target:'self',scale:'maxHp',amount:.5,durationMs:5000}]},{trigger:'onTick',intervalMs:500,effects:[{kind:'buff',target:'self',key:'fresh',modifier:'attack',amount:0,durationMs:5000}]}],ult:[]}})
 const result=run([unit('s','sola',{energy:100})],[enemy],1100)
 expect(result.events.find(e=>e.type==='status-remove')?.status).toBe('fresh')
 expect(result.events.some(e=>e.type==='status-remove'&&e.status==='shield')).toBe(false)
})
it('Gekla defers only post-shield damage into five equal payments, bypassing later shields without energy or re-deferral',()=>{
 const g=unit('g','gekla',{stats:stats(1000),skills:{...heroDefinition('gekla',config)!.skills!,passive:[...heroDefinition('gekla',config)!.skills!.passive,{trigger:'onTick',intervalMs:1500,effects:[{kind:'shield',target:'self',scale:'maxHp',amount:1,durationMs:10000}]}]}})
 const result=run([g],[unit('enemy',undefined,{stats:stats(1e6,100,1),skills:freezeAfter(1100)})],6100)
 expect(result.events.find(e=>e.cause==='attack'&&e.targetId==='g')?.amount).toBe(60)
 expect(result.events.filter(e=>e.cause==='debt').map(e=>e.amount)).toEqual([8,8,8,8,8])
 expect(result.events.filter(e=>e.type==='energy'&&e.targetId==='g'&&e.tMs>0).map(e=>e.amount)).toEqual([3])
 expect(result.events.filter(e=>e.type==='damage'&&e.targetId==='g').at(-1)?.hp).toBe(900)
})
it('Gekla clears remaining debt before healing and shielding, using the upgrade fraction',()=>{
 for(const [stars,heal] of [[1,16],[3,22.4]]){
  const result=run([unit('g','gekla',{energy:100,stars,stats:stats(1000,0,.5)})],[unit('enemy',undefined,{stats:stats(1e6,100,10),skills:freezeAfter(200)})],3100)
  expect(result.events.find(e=>e.type==='heal'&&e.targetId==='g')?.amount).toBeCloseTo(heal!)
  expect(result.events.filter(e=>e.cause==='debt')).toHaveLength(1)
  expect(result.events.find(e=>e.type==='shield'&&e.sourceId==='g')?.amount).toBe(150)
 }
})
it('debt can kill through shields, while Phoenix still rescues exactly once',()=>{
 const result=run([unit('g','gekla',{stats:stats(650)}),unit('e','eliana',{position:'back',stats:stats()})],[unit('enemy',undefined,{stats:stats(1e6,1000,1),skills:freezeAfter(1100)})],3100)
 expect(result.events.find(e=>e.type==='status-add'&&e.status==='phoenix')?.tMs).toBe(2000)
 expect(result.events.find(e=>e.type==='death'&&e.targetId==='g')?.tMs).toBe(3000)
 expect(result.events.filter(e=>e.status==='phoenix'&&e.type==='status-add')).toHaveLength(1)
})
it('Neris curses every third attack and halves incoming healing',()=>{
 const heal:SkillSet={passive:[{trigger:'always',effects:[{kind:'damage',target:'self',scale:'maxHp',amount:.9}]},{trigger:'onTick',intervalMs:1000,effects:[{kind:'heal',target:'self',scale:'maxHp',amount:.02}]}],ult:[]}
 const result=run([unit('n','neris',{stats:stats(1e6,0,1)})],[unit('healer',undefined,{stats:stats(),skills:heal})],4100)
 expect(result.events.find(e=>e.type==='status-add'&&e.status==='healing-curse')?.tMs).toBe(3000)
 expect(result.events.find(e=>e.type==='heal'&&e.tMs===4000)?.amount).toBe(100)
})
it.each([1,5])('Neris reverses aura/skill heals and lifesteal, caps each loss and never triggers energy/reactions at %s stars',stars=>{
 const heals:SkillSet={passive:[{trigger:'onTick',intervalMs:1000,effects:[{kind:'heal',target:'allAllies',scale:'maxHp',amount:1}]},{trigger:'onHitTaken',effects:[{kind:'heal',target:'self',scale:'maxHp',amount:1},{kind:'buff',target:'self',key:'reaction',modifier:'attack',amount:.1}]}],ult:[]}
 const vamp:SkillSet={passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'vamp',modifier:'lifesteal',amount:1}]}],ult:[]}
 const n=unit('n','neris',{energy:100,stars,stats:stats(1e6,0,10)})
 n.skills={...n.skills,passive:[]} // Isolate reversal from the separately tested third-attack curse.
 const result=run([n],[unit('healer',undefined,{position:'back',stats:stats(1000),skills:heals}),unit('vamp',undefined,{stats:stats(1000,100,1),skills:vamp})],1100)
 const losses=result.events.filter(e=>e.cause==='healing-reversal')
 expect(losses.some(e=>e.targetId==='healer'&&e.amount===120)).toBe(true)
 expect(losses.some(e=>e.targetId==='vamp'&&e.amount===(stars===5?90:60))).toBe(true)
 expect(losses.every(e=>e.amount!<=120)).toBe(true)
 expect(result.events.filter(e=>e.type==='energy'&&e.targetId==='healer'&&e.tMs>0)).toHaveLength(0)
 expect(result.events.some(e=>e.type==='heal'&&e.tMs>0)).toBe(false)
 expect(result.events.some(e=>e.type==='status-add'&&e.status==='reaction')).toBe(false)
 expect(result.events.find(e=>e.type==='status-add'&&e.status==='healing-reversal')?.expiresAtMs).toBe(stars===5?5100:4100)
})
it('Korvi counts both sides and continues collecting deaths while exiled',()=>{
 const result=run([unit('weak',undefined,{stats:stats(100)}),unit('k','korvi',{position:'back',stats:stats(1e6,100)})],[unit('v','vespera',{energy:100,stats:stats(1e6,0,10)}),unit('killer',undefined,{stats:stats(1e6,1000,1)})],2100,[{tMs:2000,kind:'strike',amount:100}])
 expect(result.events.find(e=>e.type==='status-add'&&e.status==='exile')?.targetId).toBe('k')
 const stacks=result.events.filter(e=>e.type==='status-add'&&e.status==='scavenger')
 expect(stacks.map(e=>e.stacks)).toEqual([1,2,3])
 expect(stacks[0]!.tMs).toBe(1000)
 expect(result.events.find(e=>e.type==='status-remove'&&e.status==='exile')!.tMs).toBe(1000)
 expect(result.events.indexOf(stacks[0]!)).toBeLessThan(result.events.findIndex(e=>e.type==='status-remove'&&e.status==='exile'))
})
it('Korvi receives an extra ult-kill charge, with a global six-stack cap',()=>{
 const suicide=(id:string,at:number)=>unit(id,undefined,{stats:stats(100),skills:{passive:[{trigger:'onTick',intervalMs:at,effects:[{kind:'damage',target:'self',scale:'maxHp',amount:1}]}],ult:[]}})
 const result=run([unit('k','korvi',{energy:100,stats:stats(1e6,1000,10)}),suicide('a',500),suicide('b',600)],[...Array.from({length:4},(_,i)=>unit('b'+i,undefined,{stats:stats(100),skills:{passive:[{trigger:'always',effects:[{kind:'damage',target:'self',scale:'maxHp',amount:.5}]}],ult:[]}})),unit('survivor',undefined,{position:'back',stats:stats(1e8)})],700)
 const charges=result.events.filter(e=>e.type==='status-add'&&e.status==='scavenger')
 expect(charges.slice(0,2).map(e=>e.stacks)).toEqual([1,2])
 expect(charges.map(e=>e.stacks)).toEqual([1,2,3,4,5,6,6])
})
it('runs 100 deterministic mixed battles from the optional 34-hero catalog without exceptions, nonfinite numbers or negative HP',()=>{
 let rng=20261208
 const draw=()=>{const d=next(rng);rng=d.nextState;return d.value}
 const ids=config.heroes.catalog.map(hero=>hero.id)
 for(let n=0;n<100;n++){
  const shuffled=[...ids]
  for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(draw()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!]}
  const team=(offset:number,side:string)=>shuffled.slice(offset,offset+5).map((id,i)=>battleUnit(id,30,1,side+i,config))
  const {teamA,teamB}=normalizeBattleSpeed(team(0,'A'),team(5,'B'),config)
  const result=simulateBattle({units:teamA},{units:teamB},rng)
  for(const event of result.events){
   for(const value of Object.values(event))if(typeof value==='number')expect(Number.isFinite(value)).toBe(true)
   if(event.hp!==undefined)expect(event.hp).toBeGreaterThanOrEqual(0)
  }
 }
},20000)
