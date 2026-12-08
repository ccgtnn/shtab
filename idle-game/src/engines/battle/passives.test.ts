import { expect,it } from 'vitest'
import { defaultBattleRules,type SkillSet } from '../../core'
import { triggerPassives } from './engine'
import { executeEffect } from './effects'
import type { Runtime,Unit } from './runtime'
it('observes a combatant only once across resurrection and counts new deaths during exile',()=>{
 const skills:SkillSet={passive:[{trigger:'onAnyDeath',whileExiled:true,uniqueTargets:true,effects:[{kind:'buff',target:'self',key:'scavenger',modifier:'attack',amount:.12,maxStacks:6}]}],ult:[]}
 const unit=(id:string):Unit=>({id,side:'A',faction:'aurora',position:'front',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},maxHp:1000,hp:1000,stars:1,rarity:'SSR',skills,energy:0,clock:0,attacks:0,statuses:[],cooldowns:new Map()})
 const observer=unit('observer'),victim=unit('victim')
 observer.exile={until:5000,sourceId:'caster',attack:0,multiplier:1}
 const r:Runtime={units:[observer,victim],tMs:1000,rules:defaultBattleRules,events:[],roll:()=>.5,trigger:(u,k,c)=>triggerPassives(r,u,k,c),effect:(u,e,c)=>executeEffect(r,u,e,c)}
 victim.hp=0;r.trigger(observer,'onAnyDeath',{target:victim})
 victim.hp=1000;victim.hp=0;r.trigger(observer,'onAnyDeath',{target:victim})
 const next=unit('another');next.hp=0;r.trigger(observer,'onAnyDeath',{target:next})
 expect(observer.statuses.find(s=>s.key==='scavenger')?.stacks).toBe(2)
 expect(r.events.filter(e=>e.type==='status-add').map(e=>e.stacks)).toEqual([1,2])
 expect(observer.exile).toBeDefined()
})
