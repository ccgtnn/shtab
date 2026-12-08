import { plantBomb } from './timed-effects'
import { starValue,upgradeThresholds,type Effect,type Target } from '../../core'
import { add,attack,damage,defense,emit,enemy,energy,heal,living,mitigatedDamage,pick,remove,shieldTotal,clearDebt,recordHpLoss,rewind,type Context,type Runtime,type Status,type Unit } from './runtime'

export function targets(r:Runtime,u:Unit,target:Target,ctx:Context):Unit[]{
  const allies=living(r,u.side),enemies=living(r,enemy(u.side))
  const front=enemies.filter(x=>x.position==='front'),back=enemies.filter(x=>x.position==='back')
  const nearest=()=>pick(r,front.length?front:enemies)
  const taunter=u.statuses.filter(s=>s.modifier==='taunt').map(s=>enemies.find(e=>e.id===s.sourceId)).find(Boolean)
  const marked=ctx.cause==='attack'?enemies.flatMap(unit=>unit.statuses.filter(s=>s.focusSide===u.side).map(status=>({unit,order:status.order??0}))).sort((a,b)=>b.order-a.order)[0]?.unit:undefined
  const single=(target:Unit|undefined)=>one(taunter??marked??target)
  const one=(x:Unit|undefined)=>x&&x.hp>0&&!x.exile?[x]:[]
  const least=(pool:Unit[],score:(x:Unit)=>number)=>pick(r,pool.filter(x=>score(x)===Math.min(...pool.map(score))))
  const value=(v:import('../../core').StarValue)=>starValue(v,u.stars,u.rarity)
  // Stable tie-break: front slots first, then input slot order; never consumes RNG.
  const lowestEnergy=(count:number)=>allies.filter(a=>a!==u).sort((a,b)=>a.energy-b.energy||
    Number(a.position==='back')-Number(b.position==='back')).slice(0,count)
  if(typeof target==='object'){
    if('lowestHpOtherAllies' in target)return allies.filter(a=>a!==u).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp).slice(0,value(target.lowestHpOtherAllies))
    if('nearestEnemies' in target)return [...front,...back].slice(0,value(target.nearestEnemies))
    if('lowestEnergyAlly' in target)return lowestEnergy(value(target.lowestEnergyAlly))
    if('randomEnemies' in target)return Array.from({length:value(target.randomEnemies)},()=>nearest()).filter((x):x is Unit=>!!x)
    const group=target.group
    const cached=group?ctx.selections?.get(group):undefined
    if(cached)return cached.filter(x=>x.hp>0&&!x.exile)
    const pool=[...enemies],count=Math.min(pool.length,value(target.randomDistinctEnemies))
    const selected=count===pool.length?pool:Array.from({length:count},()=>pool.splice(Math.floor(r.roll()*pool.length),1)[0]!)
    if(group)(ctx.selections??=new Map()).set(group,selected)
    return selected
  }
  switch(target){
    case 'self':return ctx.allowExiled&&u.hp>0?[u]:one(u)
    case 'attackTarget':return one(ctx.target)
    case 'randomBackEnemy':return one(pick(r,back))
    case 'backRowEnemiesExceptTarget':return back.filter(e=>e!==ctx.target)
    case 'lowestHpOtherAlly':return one(least(allies.filter(a=>a!==u),a=>a.hp/a.maxHp))
    case 'lowestHpDebuffedAlly':return one(least(allies.filter(a=>a.statuses.some(s=>s.kind==='debuff'||s.kind==='control'||s.kind==='dot')),a=>a.hp/a.maxHp))
    case 'lowestHpBackEnemy':return single(least(back.length?back:enemies,x=>x.hp/x.maxHp))
    case 'target':return single(ctx.target?.hp&&!ctx.target.exile?ctx.target:nearest())
    case 'attacker':return one(ctx.attacker)
    case 'frontEnemy':return single(nearest())
    case 'frontRowEnemies':return front.length?front:back
    case 'highestAttackEnemy':return single(least(enemies,x=>-attack(x)))
    case 'backRowEnemy':return single(pick(r,back.length?back:enemies))
    case 'allAllies':return allies
    case 'frontRowAllies':return allies.filter(x=>x.position==='front')
    case 'lowestEnergyAlly':return lowestEnergy(1)
    case 'allEnemies':return enemies
    case 'lowestHpEnemy':return single(least(enemies,x=>x.hp/x.maxHp))
    case 'lowestHpAlly':return one(least(allies,x=>x.hp/x.maxHp))
    case 'highestEnergyAlly':return one(least(allies.filter(a=>a!==u&&a.energy<r.rules.maxEnergy),x=>-x.energy))
    case 'lowestEnergyAllies':{
      const first=least(allies.filter(a=>a!==u),x=>x.energy)
      return [...one(first),...one(least(allies.filter(a=>a!==u&&a!==first),x=>x.energy))]
    }
  }
}
export function executeEffect(r:Runtime,u:Unit,e:Effect,ctx:Context){
  if(u.hp<=0||u.exile&&!ctx.allowExiled||u.stars<(e.minStars??1)||(e.minUpgrade!==undefined&&u.stars<upgradeThresholds(u.rarity)[e.minUpgrade-1]!)|| (e.chance!==undefined&&r.roll()>=e.chance))return
  const val=starValue(e.amount,u.stars,u.rarity)
  const expires=(duration?:import('../../core').StarValue)=>duration===undefined?Infinity:r.tMs+starValue(duration,u.stars,u.rarity)
  // Each hit selects a currently living target. Random shots are independent.
  if(e.kind==='damage'){
    const randomShots=typeof e.target==='object'&&'randomEnemies' in e.target?e.target.randomEnemies:undefined
    const repetitions=starValue(randomShots??e.hits??1,u.stars,u.rarity)
    const stackFactor=e.perDeathStack?(ctx.deadStatuses??[]).filter(s=>s.key===e.perDeathStack&&s.sourceId===u.id).reduce((n,s)=>n+s.stacks,0):1
    if(stackFactor===0)return
    const bonus=e.bonusPerStack?modifierStacks(u,e.bonusPerStack.key)*starValue(e.bonusPerStack.amount,u.stars,u.rarity):0
    for(let i=0;i<repetitions;i++)for(const target of targets(r,u,randomShots!==undefined?'frontEnemy':e.target,ctx)){
      if(u.hp<=0)break
      const amount=e.scale==='damage'?(ctx.damage??0):e.scale==='maxHp'?target.maxHp:mitigatedDamage(attack(u),defense(target),r.rules.damageK)
      const shields=e.shieldBonus?Math.min(r.units.filter(a=>a.side===u.side&&a.hp>0).reduce((sum,a)=>sum+shieldTotal(a),0)*starValue(e.shieldBonus.fraction,u.stars,u.rarity),attack(u)*starValue(e.shieldBonus.cap,u.stars,u.rarity)):0
      const dispelBonus=e.dispelMissBonus&&ctx.dispelled?.get(target.id)===0?starValue(e.dispelMissBonus,u.stars,u.rarity):0
      damage(r,u,target,amount*(val+bonus+dispelBonus)*stackFactor+shields,ctx.cause==='ult'?'ult':ctx.cause==='counter'?'counter':'effect')
      if(e.mark&&target.hp>0&&!target.exile)add(r,u,target,{kind:'debuff',key:'focus-mark',sourceId:u.id,focusSide:u.side,modifier:'damageTaken',amount:starValue(e.mark.damageTaken,u.stars,u.rarity),stacks:1,expires:expires(e.mark.durationMs)},1,false)
    }
    if(e.consumeStacks)for(const s of [...u.statuses])if(s.key===e.consumeStacks)remove(r,u,s)
    return
  }
  for(const target of targets(r,u,e.target,ctx)){
    const status=(kind:Status['kind'],key:string,duration?:import('../../core').StarValue,stacks=1):Status=>({kind,key,sourceId:u.id,amount:val,stacks,expires:expires(duration)})
    switch(e.kind){
      case 'bomb':plantBomb(r,target,val,starValue(e.delayMs,u.stars,u.rarity),starValue(e.stunMs??0,u.stars,u.rarity));break
      case 'rewind':rewind(r,u,target,val,starValue(e.windowMs,u.stars,u.rarity),e.cap);break
      case 'illusion':add(r,u,target,{...status('buff','illusion',e.durationMs),modifier:'illusion',energyOnBlock:starValue(e.energyOnBlock,u.stars,u.rarity)},1);break
      case 'dispel':{
        const fresh=target.statuses.filter(s=>s.kind==='shield'||s.kind==='buff'&&s.expires<Infinity).sort((a,b)=>(b.order??0)-(a.order??0)).slice(0,val)
        ;(ctx.dispelled??=new Map()).set(target.id,fresh.length)
        for(const buff of fresh){remove(r,target,buff,true);r.trigger(u,'onDispel',{target,gained:buff})}
        break
      }
      case 'deferDamage':add(r,u,target,{...status('buff',e.key+'-passive'),modifier:'deferDamage',deferral:{key:e.key,intervalMs:e.intervalMs,ticks:e.ticks}},1,true,ctx.allowExiled);break
      case 'clearDebt':{const erased=clearDebt(r,target);heal(r,u,target,erased*val);break}
      case 'heal':heal(r,u,target,val*(e.scale==='maxHp'?target.maxHp:attack(u)));break
      case 'rescue':{
        target.survivesHit=true
        const amount=val*target.maxHp
        add(r,u,target,{...status('shield',e.key,e.durationMs),amount},1,false)
        emit(r,'shield',u,target,{amount});break
      }
      case 'recoil':{
        const loss=Math.min(Math.max(0,target.hp-1),val*target.maxHp)
        target.hp-=loss
        recordHpLoss(r,target,loss)
        emit(r,'damage',u,target,{amount:loss,cause:'burn'});break
      }
      case 'exile':{
        const amount=attack(u)
        if(living(r,target.side).length<=1){damage(r,u,target,mitigatedDamage(amount,defense(target),r.rules.damageK)*val,'exile',false,false);break}
        const until=r.tMs+starValue(e.durationMs,u.stars,u.rarity)*(target.boss?e.bossDurationFactor:1)
        for(const mark of [...target.statuses])if(mark.focusSide)remove(r,target,mark)
        target.exile={until,sourceId:u.id,attack:amount,multiplier:val}
        target.clock=0
        emit(r,'status-add',u,target,{status:'exile',stacks:1,expiresAtMs:until});break
      }
      case 'shield':{
        const amount=val*(e.scale==='maxHp'?target.maxHp:attack(u)),before=shieldTotal(target)
        const key=e.key??'shield'
        const old=target.statuses.find(s=>s.key===key&&s.sourceId===u.id&&s.kind==='shield')
        if(old?.shieldBurst)remove(r,target,old)
        add(r,u,target,{...status('shield',key,e.durationMs),amount,...(e.shieldBurst?{shieldBurst:{fraction:starValue(e.shieldBurst.fraction,u.stars,u.rarity),cap:starValue(e.shieldBurst.cap,u.stars,u.rarity)*attack(u)},absorbed:0}:{})},1,false)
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
          if(gained&&gained.kind==='buff')add(r,u,target,{...gained,sourceId:u.id},gained.stacks)
          break
        }
        add(r,u,target,{...status(e.kind,e.key,e.durationMs,starValue(e.stacks??1,u.stars,u.rarity)),modifier:e.modifier,lowHpBonus:e.lowHpBonus,targetHpBelow:e.targetHpBelow,condition:e.condition,healingDamageCap:e.healingDamageCap},e.maxStacks??1,true,ctx.allowExiled)
        break
      }
      case 'control':add(r,u,target,{...status('control',e.key,e.durationMs),modifier:e.control==='stun'?'stun':e.control==='taunt'?'taunt':'miss'},e.maxStacks??1,false);break
      case 'dot':add(r,u,target,{...status('dot',e.key,e.durationMs,starValue(e.stacks??1,u.stars,u.rarity)),nextTick:r.tMs+e.intervalMs,interval:e.intervalMs},e.maxStacks??1,false);break
      case 'summon':add(r,u,target,{...status('summon',e.key,e.durationMs),speedBonus:starValue(e.speedBonus,u.stars,u.rarity)},1,false);emit(r,'summon',u,target,{status:e.key,amount:val,expiresAtMs:expires(e.durationMs)});break
    }
  }
}

function modifierStacks(u:Unit,key:string){return u.statuses.filter(s=>s.key===key).reduce((n,s)=>n+s.stacks,0)}
