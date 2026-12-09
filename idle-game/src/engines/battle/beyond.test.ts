import { expect,it } from 'vitest'
import { defaultBattleRules,type SkillSet,type Effect } from '../../core'
import { executeEffect } from './effects'
import { simulateBattle,triggerPassives } from './engine'
import { attack,damage,energy,shieldTotal,type Runtime,type Unit } from './runtime'
const blank:SkillSet={ult:[],passive:[]}
const unit=(id:string,side:'A'|'B'='A'):Unit=>({id,heroId:id,side,faction:'aurora',position:'front',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},maxHp:1000,hp:1000,stars:1,rarity:'SSR',skills:blank,energy:0,clock:0,attacks:0,statuses:[],cooldowns:new Map()})
const runtime=(units:Unit[],roll=()=>.5):Runtime=>{const r:Runtime={units,tMs:0,rules:defaultBattleRules,events:[],roll,trigger:(u,k,c)=>triggerPassives(r,u,k,c),effect:(u,e,c)=>executeEffect(r,u,e,c)};return r}
it('rescue revives the first fallen once per battle, otherwise heals the lowest percentage',()=>{
 const caster=unit('garden'),first=unit('first'),second=unit('second'),r=runtime([caster,second,first])
 first.hp=0;second.hp=0
 r.events.push({tMs:0,type:'death',targetId:first.id},{tMs:0,type:'death',targetId:second.id})
 const rescue:Effect={kind:'rescue',target:'lowestHpAlly',key:'revive',amount:.5,revive:true,fallbackHeal:.3}
 executeEffect(r,caster,rescue,{})
 expect(first.hp).toBe(500);expect(second.hp).toBe(0)
 executeEffect(r,caster,rescue,{})
 expect(first.hp).toBe(800);expect(second.hp).toBe(0)
 first.hp=0;caster.hp=400;executeEffect(r,caster,rescue,{})
 expect(first.hp).toBe(0);expect(caster.hp).toBe(700)
})
it('summoned SSR starts with full energy, casts, disappears after exactly eight seconds without a death',()=>{
 const caster=unit('caller'),guest=unit('guest'),foe=unit('foe','B')
 caster.skills={ult:[{kind:'summonHero',target:'self',amount:1,durationMs:8000}],passive:[]};caster.energy=100;caster.stats.attack=0
 guest.skills={ult:[{kind:'damage',target:'frontEnemy',amount:2}],passive:[]};caster.reinforcements=[guest]
 foe.stats={...foe.stats,hp:100000,attack:0,attackSpeed:0}
 const result=simulateBattle({units:[caster]},{units:[foe]},19,{...defaultBattleRules,limitMs:10000})
 const summoned=result.events.find(e=>e.type==='summon'&&e.unit)!
 expect(summoned.energy).toBe(100);expect(summoned.unit?.heroId).toBe('guest')
 expect(result.events.some(e=>e.type==='ult'&&e.sourceId===summoned.targetId)).toBe(true)
 expect(result.events.find(e=>e.type==='summon'&&e.removed)?.tMs).toBe(summoned.tMs+8000)
 expect(result.events.some(e=>e.type==='death'&&e.targetId===summoned.targetId)).toBe(false)
 expect(result).toEqual(simulateBattle({units:[caster]},{units:[foe]},19,{...defaultBattleRules,limitMs:10000}))
})
it('copy uses 80% power without spending energy; the fallback hits for 250%',()=>{
 const caster=unit('nameless'),foe=unit('enemy','B'),r=runtime([caster,foe])
 caster.energy=71
 r.lastUlts=new Map([['A',{sourceId:'ally',effects:[{kind:'damage',target:'frontEnemy',amount:2}]}]])
 const effect:Effect={kind:'repeatUlt',target:'frontEnemy',amount:.8,fallbackDamage:2.5}
 executeEffect(r,caster,effect,{cause:'ult'})
 expect(foe.hp).toBe(840);expect(caster.energy).toBe(71)
 r.lastUlts.clear();executeEffect(r,caster,effect,{cause:'ult'})
 expect(foe.hp).toBe(590)
})
it('architect borrows 10% of strongest ally attack and shields using source HP; dispels both polarities',()=>{
 const caster=unit('architect'),ally=unit('ally'),foe=unit('foe','B'),r=runtime([caster,ally,foe])
 ally.stats.attack=300;ally.maxHp=2000
 executeEffect(r,caster,{kind:'buff',target:'self',modifier:'attack',amount:.1,scale:'strongestAllyAttack',key:'borrowed'},{})
 expect(attack(caster)).toBe(130)
 executeEffect(r,caster,{kind:'shield',target:'allAllies',amount:.1,scale:'sourceMaxHp'},{})
 expect(shieldTotal(ally)).toBe(100)
 executeEffect(r,foe,{kind:'debuff',target:'allEnemies',modifier:'attack',amount:-.2,key:'bad'},{})
 executeEffect(r,foe,{kind:'buff',target:'self',modifier:'attack',amount:.2,key:'good'},{})
 executeEffect(r,caster,{kind:'dispel',target:'allAllies',amount:1,all:true,polarity:'negative'},{})
 executeEffect(r,caster,{kind:'dispel',target:'allEnemies',amount:1,all:true,polarity:'positive'},{})
 expect(ally.statuses.every(s=>s.kind!=='debuff')).toBe(true)
 expect(shieldTotal(ally)).toBe(100);expect(foe.statuses).toEqual([])
})
it('sleep targets two strongest enemies, blocks all energy, survives damage and heals allies; slow gain lasts three seconds',()=>{
 const singer=unit('singer'),ally=unit('ally'),a=unit('a','B'),b=unit('b','B'),c=unit('c','B'),r=runtime([singer,ally,a,b,c])
 a.stats.attack=200;b.stats.attack=300;c.stats.attack=50
 executeEffect(r,singer,{kind:'control',control:'sleep',target:{highestAttackEnemies:2},amount:1,sleepHeal:.04,durationMs:4000,key:'lullaby-sleep'},{})
 expect(a.statuses[0]?.expires).toBe(4000);expect(b.statuses[0]?.modifier).toBe('sleep');expect(c.statuses).toEqual([])
 energy(r,singer,a,40,true);damage(r,singer,a,10,'effect');expect(a.energy).toBe(0);expect(a.statuses[0]?.modifier).toBe('sleep')
 expect(r.sleepSongs?.get(singer.id)).toMatchObject({fraction:.04,nextTick:1000})
 r.tMs=1000
 executeEffect(r,singer,{kind:'debuff',target:'target',modifier:'energyGain',amount:-.2,durationMs:3000,key:'slow'},{target:c})
 energy(r,singer,c,10);expect(c.energy).toBe(8);expect(c.statuses[0]?.expires).toBe(4000)
})
it('ally death energy passive ignores enemy deaths and garden heals every six seconds',()=>{
 const caller=unit('caller'),ally=unit('ally'),foe=unit('foe','B'),r=runtime([caller,ally,foe])
 caller.skills={ult:[],passive:[{trigger:'onAnyDeath',targetSide:'ally',effects:[{kind:'buff',target:'self',modifier:'energy',amount:30,key:'energy'}]}]}
 r.trigger(caller,'onAnyDeath',{target:foe});expect(caller.energy).toBe(0)
 r.trigger(caller,'onAnyDeath',{target:ally});expect(caller.energy).toBe(30)
 caller.skills={ult:[],passive:[{trigger:'onTick',intervalMs:6000,effects:[{kind:'heal',target:'lowestHpAlly',amount:.04,scale:'maxHp'}]}]}
 ally.hp=500;r.tMs=5900;r.trigger(caller,'onTick',{});expect(ally.hp).toBe(500)
 r.tMs=6000;r.trigger(caller,'onTick',{});expect(ally.hp).toBe(540)
})
