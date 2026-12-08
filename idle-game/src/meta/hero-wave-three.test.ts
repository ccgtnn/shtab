import { expect,it } from 'vitest'
import { defaultBattleRules,type BattleUnitInput,type SkillSet } from '../core'
import { simulateBattle } from '../engines'
import { heroDefinition } from './heroes'
import { economyConfig } from './economy/config'
import { enemyTeam } from './campaign'
const empty:SkillSet={passive:[],ult:[]}
const unit=(id:string,heroId?:string,overrides:Partial<BattleUnitInput>={}):BattleUnitInput=>({
 id,faction:'aurora',position:'front',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},stars:1,
 ...(heroId?{heroId,rarity:heroDefinition(heroId)!.rarity}:{}),skills:heroId?heroDefinition(heroId)!.skills!:empty,...overrides,
})
const stats=(hp=1000,attack=0,attackSpeed=0)=>({hp,attack,defense:0,attackSpeed})
const run=(a:BattleUnitInput[],b:BattleUnitInput[],limitMs=4000,boardEffects:Parameters<typeof simulateBattle>[5]=[])=>simulateBattle({units:a},{units:b},42,{...defaultBattleRules,limitMs},[],boardEffects)
it('Phoenix saves another ally exactly once, never herself or after her death',()=>{
 const saved=run([unit('weak',undefined,{stats:stats(100)}),unit('e','eliana',{position:'back',stats:stats()})],[unit('killer',undefined,{stats:stats(10000,200,1)})],3000)
 const rescue=saved.events.filter(e=>e.type==='status-add'&&e.status==='phoenix')
 expect(rescue).toHaveLength(1);expect(rescue[0]!.targetId).toBe('weak')
 expect(saved.events.find(e=>e.type==='damage'&&e.targetId==='weak')!.hp).toBe(1)
 expect(saved.events.some(e=>e.type==='death'&&e.targetId==='weak')).toBe(true)
 const alone=run([unit('e','eliana',{stats:stats(100)})],[unit('killer',undefined,{stats:stats(10000,200,1)})])
 expect(alone.events.some(e=>e.status==='phoenix')).toBe(false)
 const dead=run([unit('e','eliana',{stats:stats(100)}),unit('weak',undefined,{position:'back',stats:stats(100)})],[unit('killer',undefined,{stats:stats(10000,200,1)})])
 expect(dead.events.some(e=>e.status==='phoenix')).toBe(false)
})
it.each(['dot','reflect','board'] as const)('Phoenix handles lethal %s in the shared damage path',cause=>{
 const e=unit('e','eliana',{position:'back',stats:stats()})
 const weak=unit('weak',undefined,{stats:stats(100,cause==='reflect'?200:0,cause==='reflect'?1:0)})
 const foe=unit('foe',undefined,{stats:stats(10000,200),skills:{passive:[{trigger:'always',effects:cause==='dot'?[{kind:'dot',target:'allEnemies',key:'poison',amount:1,intervalMs:1000,durationMs:2000}]:cause==='reflect'?[{kind:'buff',target:'self',key:'reflect',modifier:'reflect',amount:1}]:[]}],ult:[]}})
 const result=cause==='board'?run([foe],[weak,e],1100,[{kind:'strike',amount:200,tMs:1000}]):run([weak,e],[foe],1100)
 expect(result.events.find(event=>event.type==='status-add'&&event.status==='phoenix')?.targetId).toBe('weak')
 expect(result.events.find(event=>event.type==='damage'&&event.targetId==='weak')?.hp).toBe(1)
})
it('the Door damages the last available enemy immediately without exiling',()=>{
 const result=run([unit('v','vespera',{energy:100})],[unit('enemy',undefined,{stats:stats(10000)})],1100)
 expect(result.events.some(e=>e.status==='exile')).toBe(false)
 expect(result.events.find(e=>e.cause==='exile')?.amount).toBe(250)
})
it('exile excludes all targeting, healing, shielding and status ticks, then returns even after caster death',()=>{
 const high=unit('high',undefined,{stats:stats(10000,5000),skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'temporary',modifier:'defense',amount:.1,durationMs:500},{kind:'dot',target:'self',key:'poison',amount:.001,intervalMs:200,durationMs:4000}]}],ult:[]}})
 const low=unit('low',undefined,{stats:stats(10000,3000,1),skills:{passive:[{trigger:'onTick',intervalMs:200,effects:[{kind:'heal',target:'allAllies',scale:'maxHp',amount:.1},{kind:'shield',target:'allAllies',scale:'maxHp',amount:.001,durationMs:100}]}],ult:[]}})
 const result=run([unit('v','vespera',{energy:100,stats:stats(1000,100,10)}),unit('ally',undefined,{position:'back',stats:stats(10000)})],[high,low],2700)
 const exile=result.events.find(e=>e.status==='exile'&&e.type==='status-add')!
 expect(exile.targetId).toBe('high');expect(exile.tMs).toBe(100)
 const returned=result.events.find(e=>e.status==='exile'&&e.type==='status-remove')!
 expect(returned.tMs).toBe(2600)
 expect(result.events.find(e=>e.type==='death'&&e.targetId==='v')!.tMs).toBeLessThan(returned.tMs)
 expect(result.events.some(e=>e.targetId==='high'&&e.tMs>100&&e.tMs<2600)).toBe(false)
 expect(result.events.some(e=>e.targetId==='high'&&e.type==='damage'&&e.cause==='exile')).toBe(true)
 expect(result.events.some(e=>e.targetId==='high'&&e.type==='status-remove'&&e.status==='temporary')).toBe(false)
})
it('exile returns immediately when the other enemies die; bosses spend half the time behind the Door',()=>{
 const caster=unit('v','vespera',{energy:100,stats:stats(1000,100,10)})
 const enemies=[unit('high',undefined,{stats:stats(10000,200)}),unit('low',undefined,{stats:stats(1000,1)})]
 const early=run([caster],enemies,500,[{kind:'strike',amount:100,tMs:200}])
 expect(early.events.find(e=>e.status==='exile'&&e.type==='status-remove')?.tMs).toBe(200)
 expect(early.winner).toBe('timeout') // Exiled enemy was still alive, not a premature win.
 const boss=run([caster],[{...enemies[0]!,boss:true},{...enemies[1]!,stats:stats(10000,1)}],1500)
 expect(boss.events.find(e=>e.status==='exile'&&e.type==='status-add')?.expiresAtMs).toBe(1350)
 expect(boss.events.find(e=>e.status==='exile'&&e.type==='status-remove')?.tMs).toBe(1400)
})
it('heat grows on connected hits, caps at ten, burns without killing/energy and is consumed after row damage',()=>{
 const result=run([unit('r','ragna',{stats:stats(1,100,1)})],[unit('front',undefined,{stats:stats(1e9)}),unit('back',undefined,{position:'back',stats:stats(1e9)})],11100)
 expect(result.events.filter(e=>e.status==='heat'&&e.type==='status-add').map(e=>e.stacks)).toEqual([1,2,3,4,5,6,7,8,9,10])
 expect(result.events.filter(e=>e.cause==='burn').every(e=>e.hp===1)).toBe(true)
 expect(result.events.filter(e=>e.type==='energy'&&e.targetId==='r'&&e.amount!>0).map(e=>e.amount)).toEqual(Array(10).fill(10))
 expect(result.events.find(e=>e.cause==='ult'&&e.targetId==='front')?.amount).toBeCloseTo(288)
 expect(result.events.some(e=>e.cause==='ult'&&e.targetId==='back')).toBe(false)
 expect(result.events.filter(e=>e.status==='heat'&&e.type==='status-remove')).toHaveLength(1)
 const misses=run([unit('r','ragna',{skills:{...heroDefinition('ragna')!.skills!,passive:[{trigger:'always',effects:[{kind:'control',target:'self',key:'blind',control:'blind',amount:1}]},...heroDefinition('ragna')!.skills!.passive]}})],[unit('target',undefined,{stats:stats(1e9)})])
 expect(misses.events.some(e=>e.status==='heat')).toBe(false)
})
it('gravity shield bursts once with a per-target cap and taunts ordinary attacks and single-target ults',()=>{
 const y=unit('y','yunona',{position:'back',stats:stats(10000,10,10),energy:100})
 const enemy=unit('enemy',undefined,{stats:stats(10000,10000,1)})
 const other=unit('other',undefined,{stats:stats(10000,0,1),energy:100,skills:{passive:[],ult:[{kind:'damage',target:'lowestHpEnemy',amount:.1}]}})
 const result=run([unit('front',undefined,{stats:stats(100)}),y],[enemy,other],1000)
 const blasts=result.events.filter(e=>e.cause==='shield-burst')
 expect(blasts).toHaveLength(2)
 expect(blasts.map(e=>e.amount)).toEqual([20,20])
 expect(result.events.filter(e=>e.type==='attack'&&e.sourceId==='enemy').every(e=>e.targetId==='y')).toBe(true)
 expect(result.events.find(e=>e.type==='ult'&&e.sourceId==='other')?.targetId).toBe('y')
})
it('a partly absorbed gravity shield bursts on expiry and a shield grants conditional defense',()=>{
 const y=unit('y','yunona',{energy:100,stats:{...stats(1000,100,1),defense:100}})
 const result=run([y],[unit('enemy',undefined,{stats:stats(10000,100,.25)})],5100)
 const hit=result.events.find(e=>e.type==='shield'&&e.targetId==='y'&&e.amount!<0&&e.status==='gravity-shield')!
 expect(hit.amount).toBeCloseTo(-100*.6/(.6+115/100))
 expect(result.events.filter(e=>e.cause==='shield-burst')).toHaveLength(1)
 expect(result.events.find(e=>e.cause==='shield-burst')!.amount).toBeCloseTo(-hit.amount!*.4)
})
it('keeps all 24 historical enemy templates and known stage stats unchanged',()=>{
 const old={...economyConfig,heroes:{...economyConfig.heroes,catalog:economyConfig.heroes.catalog.slice(0,24)},campaign:{...economyConfig.campaign,enemyCatalogIds:undefined}}
 expect(economyConfig.campaign.enemyCatalogIds).toHaveLength(24)
 for(const [chapter,stage] of [[1,1],[1,20],[10,20],[17,7],[60,20],[100,1]])expect(enemyTeam(chapter!,stage!)).toEqual(enemyTeam(chapter!,stage!,old))
})

it('cannot exile an already exiled enemy again',()=>{
 const v=unit('v','vespera',{energy:100,stats:stats(1000,1,10)})
 v.skills={...v.skills,passive:[{trigger:'onTick',intervalMs:200,effects:[{kind:'buff',target:'self',key:'energy',modifier:'energy',amount:100}]}]}
 const result=run([v],[unit('high',undefined,{stats:stats(1e6,200)}),unit('low',undefined,{stats:stats(1e6,1)})],1000)
 expect(result.events.filter(e=>e.type==='status-add'&&e.status==='exile')).toHaveLength(1)
 expect(result.events.filter(e=>e.type==='damage'&&e.targetId==='high')).toHaveLength(0)
})
it('shield explosions and reflection finish without a recursive damage chain',()=>{
 const shield:SkillSet={passive:[{trigger:'always',effects:[{kind:'shield',target:'self',key:'test',scale:'maxHp',amount:.1,durationMs:1000,shieldBurst:{fraction:1,cap:2}},{kind:'buff',target:'self',key:'reflect',modifier:'reflect',amount:1}]}],ult:[]}
 const result=run([unit('a',undefined,{skills:shield,stats:stats(1000,200,2)})],[unit('b',undefined,{skills:shield,stats:stats(1000,200,2)})],2000)
 expect(result.events.filter(e=>e.cause==='shield-burst').length).toBeLessThanOrEqual(2)
 expect(result.events.length).toBeLessThan(100)
 expect(result.events.every((e,i,events)=>!i||e.tMs>=events[i-1]!.tMs)).toBe(true)
})
