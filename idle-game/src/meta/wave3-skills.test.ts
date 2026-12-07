import { createHash } from 'node:crypto'
import { expect,it } from 'vitest'
import { defaultBattleRules,type BattleUnitInput,type SkillSet } from '../core'
import { heroSkills } from './hero-skills'
import { simulateBattle } from '../engines'

const empty:SkillSet={passive:[],ult:[]}
const unit=(id:string,skills:SkillSet=empty,stars=1,energy=0):BattleUnitInput=>({
 id,faction:'aurora',position:'front',rarity:'SSR',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},stars,energy,skills,
})
const still=(id:string,skills=empty)=>({...unit(id,skills),stats:{hp:1000,attack:0,defense:0,attackSpeed:0}})
const hurt:SkillSet={passive:[{trigger:'always',effects:[{kind:'damage',target:'self',amount:.5,scale:'maxHp'}]}],ult:[]}
const rules={...defaultBattleRules,limitMs:1000,faction:{minCount:99,bonus:0,fullCount:99,fullBonus:0}}
const run=(a:BattleUnitInput[],b:BattleUnitInput[],limitMs=1000)=>{
 const inputs=JSON.stringify([a,b])
 const result=simulateBattle({units:a},{units:b},42,{...rules,limitMs})
 expect(simulateBattle({units:a},{units:b},42,{...rules,limitMs})).toEqual(result)
 expect(JSON.stringify([a,b])).toBe(inputs)
 return result
}
for(const stars of [1,3,5]){
 it('Ingrid passive protects front allies at '+stars+' stars',()=>{
  const skill=heroSkills.ingrid!.skills
  const hero=still('ingrid',{passive:skill.passive,ult:[]});hero.stars=stars
  const back={...still('back'),position:'back' as const}
  const enemy=unit('enemy',{passive:[],ult:[{kind:'damage',target:'allEnemies',amount:1}]},1,100)
  const result=run([hero,still('front'),back],[enemy])
  const hits=result.events.filter(e=>e.type==='damage')
  expect(hits.filter(e=>e.targetId!=='back').map(e=>e.amount)).toEqual([stars>=3?85:90,stars>=3?85:90])
  expect(hits.find(e=>e.targetId==='back')?.amount).toBe(100)
 })
 it('Ingrid ult shields each ally and stuns the two nearest slots at '+stars+' stars',()=>{
  const hero=unit('ingrid',{passive:[],ult:heroSkills.ingrid!.skills.ult},stars,100)
  const result=run([hero,still('ally')],[{...still('back'),position:'back'},still('front1'),still('front2')])
  expect(result.events.filter(e=>e.type==='shield').map(e=>e.amount)).toEqual([stars===5?300:250,stars===5?300:250])
  const stuns=result.events.filter(e=>e.type==='status-add'&&e.status==='stun')
  expect(stuns.map(e=>e.targetId)).toEqual(['front1','front2'])
  expect(stuns.map(e=>e.expiresAtMs)).toEqual([stars===5?2500:2000,stars===5?2500:2000])
 })
 it('Kira passive checks HP strictly below thirty percent at '+stars+' stars',()=>{
  const hero=unit('kira',{passive:[heroSkills.kira!.skills.passive[0]!],ult:[]},stars)
  for(const [loss,bonus] of [[.7,1],[.8,stars>=3?1.5:1.4]] as const){
   const target=still('target',{passive:[{trigger:'always',effects:[{kind:'damage',target:'self',amount:loss,scale:'maxHp'}]}],ult:[]})
   const result=run([hero],[target])
   expect(result.events.find(e=>e.type==='damage'&&e.sourceId==='kira')?.amount).toBeCloseTo(100*bonus)
  }
 })
 it('Kira ult chooses the weakest enemy and refunds energy only on its kill at '+stars+' stars',()=>{
  const skill=heroSkills.kira!.skills
  const hero=unit('kira',{passive:[skill.passive[1]!],ult:skill.ult},stars,100)
  for(const [loss,lethal] of [[.5,false],[.9,true]] as const){
   const target=still('weak',{passive:[{trigger:'always',effects:[{kind:'damage',target:'self',amount:loss,scale:'maxHp'}]}],ult:[]})
   const result=run([hero],[still('healthy'),target])
   const hit=result.events.find(e=>e.type==='damage'&&e.sourceId==='kira')
   expect(hit?.targetId).toBe('weak')
   expect(hit?.amount).toBe(lethal?100:stars===5?350:300)
   const refund=result.events.filter(e=>e.type==='energy'&&e.sourceId==='kira'&&e.targetId==='kira'&&(e.amount??0)>0)
   expect(refund.map(e=>e.amount)).toEqual(lethal?[stars===5?60:50]:[])
  }
 })
 it('Ferra passive heals the lowest HP ally at five seconds at '+stars+' stars',()=>{
  const hero=still('ferra',{passive:heroSkills.ferra!.skills.passive,ult:[]});hero.stars=stars
  const result=run([hero,still('hurt',hurt)],[still('enemy')],5000)
  const heals=result.events.filter(e=>e.type==='heal')
  expect(heals.map(e=>[e.tMs,e.targetId,e.amount])).toEqual([[5000,'hurt',stars>=3?80:60]])
 })
 it('Ferra ult buffs all allies for five seconds at '+stars+' stars',()=>{
  const hero=unit('ferra',{passive:[],ult:heroSkills.ferra!.skills.ult},stars,100)
  const result=run([hero,still('ally')],[still('enemy')])
  const buffs=result.events.filter(e=>e.type==='status-add')
  expect(buffs.map(e=>e.amount)).toEqual([stars===5?.30:.25,stars===5?.30:.25,stars===5?.25:.20,stars===5?.25:.20])
  expect(buffs.every(e=>e.expiresAtMs===6000)).toBe(true)
 })
 it('Snezhana passive slows every third connected shot at '+stars+' stars',()=>{
  const hero=unit('snezhana',{passive:heroSkills.snezhana!.skills.passive,ult:[]},stars)
  const result=run([hero],[still('enemy')],3000)
  expect(result.events.filter(e=>e.type==='status-add').map(e=>[e.tMs,e.amount,e.expiresAtMs])).toEqual([[3000,stars>=3?-.35:-.30,6000]])
 })
 it('Snezhana ult damages and slows every enemy at '+stars+' stars',()=>{
  const hero=unit('snezhana',{passive:[],ult:heroSkills.snezhana!.skills.ult},stars,100)
  const result=run([hero],[still('enemy1'),still('enemy2')])
  expect(result.events.filter(e=>e.type==='damage').map(e=>e.amount)).toEqual([stars===5?150:120,stars===5?150:120])
  expect(result.events.filter(e=>e.type==='status-add').map(e=>[e.amount,e.expiresAtMs])).toEqual([[stars===5?-.25:-.20,5000],[stars===5?-.25:-.20,5000]])
 })
}
it('golden log covers threshold damage, nearest selection and ult kill refund',()=>{
 const a=unit('kira',heroSkills.kira!.skills,5,100)
 const b=still('weak',{passive:[{trigger:'always',effects:[{kind:'damage',target:'self',amount:.9,scale:'maxHp'}]}],ult:[]})
 const result=run([a,unit('ingrid',heroSkills.ingrid!.skills,5,100)],[b,still('front2'),{...still('back'),position:'back'}],2000)
 expect(createHash('sha256').update(JSON.stringify(result.events)).digest('hex')).toBe('7943bcb05fcd5cead5f8ce47a1f271bc8b306a593243c46ad5a0bc0d8bb9e5af')
})

it('basic attack kills never activate ult-only energy refund',()=>{
 const skill=heroSkills.kira!.skills
 const hero=unit('kira',{passive:[skill.passive[1]!],ult:[]})
 const target=still('target',{passive:[{trigger:'always',effects:[{kind:'damage',target:'self',amount:.95,scale:'maxHp'}]}],ult:[]})
 const result=run([hero],[target])
 expect(result.events.filter(e=>e.type==='energy'&&e.sourceId==='kira'&&e.targetId==='kira'&&(e.amount??0)>0).map(e=>e.amount)).toEqual([10])
})
