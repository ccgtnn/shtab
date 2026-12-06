import { starValue,type Effect,type Target } from '../../core'
import { add,attack,damage,defense,emit,enemy,energy,heal,living,mitigatedDamage,pick,remove,shieldTotal,type Context,type Runtime,type Status,type Unit } from './runtime'

export function targets(r:Runtime,u:Unit,target:Target,ctx:Context):Unit[]{
  const allies=living(r,u.side),enemies=living(r,enemy(u.side))
  const front=enemies.filter(x=>x.position==='front'),back=enemies.filter(x=>x.position==='back')
  const nearest=()=>pick(r,front.length?front:enemies)
  const one=(x:Unit|undefined)=>x&&x.hp>0?[x]:[]
  const least=(pool:Unit[],score:(x:Unit)=>number)=>pick(r,pool.filter(x=>score(x)===Math.min(...pool.map(score))))
  if(typeof target==='object')return Array.from({length:starValue(target.randomEnemies,u.stars)},()=>nearest()).filter((x):x is Unit=>!!x)
  switch(target){
    case 'self':return one(u)
    case 'target':return one(ctx.target?.hp?ctx.target:nearest())
    case 'attacker':return one(ctx.attacker)
    case 'frontEnemy':return one(nearest())
    case 'backRowEnemy':return one(pick(r,back.length?back:enemies))
    case 'allAllies':return allies
    case 'allEnemies':return enemies
    case 'lowestHpAlly':return one(least(allies,x=>x.hp/x.maxHp))
    case 'highestEnergyAlly':return one(least(allies.filter(a=>a!==u&&a.energy<r.rules.maxEnergy),x=>-x.energy))
    case 'lowestEnergyAllies':{
      const first=least(allies.filter(a=>a!==u),x=>x.energy)
      return [...one(first),...one(least(allies.filter(a=>a!==u&&a!==first),x=>x.energy))]
    }
  }
}
export function executeEffect(r:Runtime,u:Unit,e:Effect,ctx:Context){
  if(u.hp<=0||u.stars<(e.minStars??1)|| (e.chance!==undefined&&r.roll()>=e.chance))return
  const val=starValue(e.amount,u.stars)
  const expires=(duration?:import('../../core').StarValue)=>duration===undefined?Infinity:r.tMs+starValue(duration,u.stars)
  // Each hit selects a currently living target. Random shots are independent.
  if(e.kind==='damage'){
    const repetitions=(typeof e.target==='object'?starValue(e.target.randomEnemies,u.stars):starValue(e.hits??1,u.stars))
    const stackFactor=e.perDeathStack?(ctx.deadStatuses??[]).filter(s=>s.key===e.perDeathStack&&s.sourceId===u.id).reduce((n,s)=>n+s.stacks,0):1
    if(stackFactor===0)return
    for(let i=0;i<repetitions;i++)for(const target of targets(r,u,typeof e.target==='object'?'frontEnemy':e.target,ctx)){
      if(u.hp<=0)break
      const amount=e.scale==='damage'?(ctx.damage??0):e.scale==='maxHp'?target.maxHp:mitigatedDamage(attack(u),defense(target),r.rules.damageK)
      damage(r,u,target,amount*val*stackFactor,ctx.cause==='ult'?'ult':'effect')
    }
    return
  }
  for(const target of targets(r,u,e.target,ctx)){
    const status=(kind:Status['kind'],key:string,duration?:import('../../core').StarValue,stacks=1):Status=>({kind,key,sourceId:u.id,amount:val,stacks,expires:expires(duration)})
    switch(e.kind){
      case 'heal':heal(r,u,target,val*(e.scale==='maxHp'?target.maxHp:attack(u)));break
      case 'shield':{
        const amount=val*(e.scale==='maxHp'?target.maxHp:attack(u)),before=shieldTotal(target)
        add(r,u,target,{...status('shield','shield',e.durationMs),amount},1,false)
        emit(r,'shield',u,target,{amount:shieldTotal(target)-before});break
      }
      case 'buff':case 'debuff':{
        if(e.modifier==='energy'){energy(r,u,target,val);break}
        if(e.modifier==='cleanse'){
          const bad=target.statuses.filter(s=>s.kind==='debuff'||s.kind==='control'||s.kind==='dot')
          for(let i=0;i<val&&bad.length;i++){const s=bad.shift()!;remove(r,target,s)}
          break
        }
        if(e.modifier==='copy'){
          const gained=ctx.gained
          if(gained&&gained.kind==='buff')add(r,u,target,{...gained,sourceId:u.id},gained.stacks,false)
          break
        }
        add(r,u,target,{...status(e.kind,e.key,e.durationMs,starValue(e.stacks??1,u.stars)),modifier:e.modifier,lowHpBonus:e.lowHpBonus},e.maxStacks??1)
        break
      }
      case 'control':add(r,u,target,{...status('control',e.key,e.durationMs),modifier:e.control==='stun'?'stun':'miss'},e.maxStacks??1,false);break
      case 'dot':add(r,u,target,{...status('dot',e.key,e.durationMs,starValue(e.stacks??1,u.stars)),nextTick:r.tMs+e.intervalMs,interval:e.intervalMs},e.maxStacks??1,false);break
      case 'summon':add(r,u,target,{...status('summon',e.key,e.durationMs),speedBonus:starValue(e.speedBonus,u.stars)},1,false);emit(r,'summon',u,target,{status:e.key,amount:val,expiresAtMs:expires(e.durationMs)});break
    }
  }
}
