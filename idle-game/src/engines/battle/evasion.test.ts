import { expect,it,vi } from 'vitest'
import { defaultBattleRules } from '../../core'
import { damage,type Runtime,type Unit } from './runtime'
it('caps evasion at 60% and consumes RNG only for eligible ordinary attacks',()=>{
 const unit=(id:string,side:Unit['side']):Unit=>({id,side,faction:'nebula',position:'front',stars:1,stats:{hp:1000,attack:100,defense:0,attackSpeed:1},skills:{passive:[],ult:[]},maxHp:1000,hp:1000,energy:0,clock:0,attacks:0,statuses:[],cooldowns:new Map()})
 const a=unit('a','A'),b=unit('b','B'),roll=vi.fn(()=>.7),trigger=vi.fn()
 const r:Runtime={units:[a,b],rules:defaultBattleRules,tMs:100,events:[],roll,trigger,effect:vi.fn()}
 b.statuses.push({key:'dodge',kind:'buff',modifier:'dodge',sourceId:'b',amount:1.2,stacks:1,expires:Infinity})
 expect(damage(r,a,b,100,'attack')).toBe(true);expect(b.hp).toBe(900);expect(roll).toHaveBeenCalledOnce()
 roll.mockReturnValue(.59);trigger.mockClear()
 expect(damage(r,a,b,100,'attack')).toBe(false);expect(b.hp).toBe(900)
 expect(trigger).toHaveBeenCalledExactlyOnceWith(b,'onDodge',{attacker:a,target:a,cause:'counter'})
 roll.mockClear()
 damage(r,a,b,100,'counter');expect(roll).not.toHaveBeenCalled()
 b.statuses.push({key:'stun',kind:'control',modifier:'stun',sourceId:'a',amount:1,stacks:1,expires:1000})
 damage(r,a,b,100,'attack');expect(roll).not.toHaveBeenCalled()
 b.statuses=[];damage(r,a,b,100,'attack');expect(roll).not.toHaveBeenCalled()
 b.exile={until:1000,sourceId:'a',attack:100,multiplier:1}
 damage(r,a,b,100,'attack');expect(roll).not.toHaveBeenCalled()
})
