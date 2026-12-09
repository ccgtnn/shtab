import { boardEffectKinds,calculateFactionBonus,defaultBattleRules,next,starValue,type BoardEffect,type BattleResult,type BattleRules,type BattleTeam,type Side,type Trigger,type Winner } from '../../core'
import { tickBombs,detonateDeathBombs } from './timed-effects'
import { applyBoardEffect } from './board-effects'
import { executeEffect,targets } from './effects'
import { attack,damage,defense,emit,energy,heal,living,mitigatedDamage,modifier,remove,speed,stunned,updateExiles,returnStrandedExiles,tickDebt,type Context,type Runtime,type Unit } from './runtime'

function init(team:BattleTeam,side:Side,rules:BattleRules):Unit[]{
  if(team.units.length<1||team.units.length>5)throw Error('Battle team must contain 1–5 units')
  const factor=(1+calculateFactionBonus(team.units.map(u=>u.faction),rules.faction))*(team.neuroSync??1)
  if(!Number.isFinite(factor)||factor<=0)throw Error('Invalid team multiplier')
  const attackMultiplier=team.attackMultiplier??1,startingEnergy=team.startingEnergy??0
  if(!Number.isFinite(attackMultiplier)||attackMultiplier<=0||!Number.isFinite(startingEnergy)||startingEnergy<0)throw Error('Invalid team combat bonuses')
  return team.units.map(input=>{
    if(!Object.values(input.stats).every(n=>Number.isFinite(n)&&n>=0)||input.stats.hp<=0)throw Error('Invalid unit stats')
    const stats={hp:input.stats.hp*factor,attack:input.stats.attack*factor*attackMultiplier,defense:input.stats.defense*factor,attackSpeed:input.stats.attackSpeed*factor}
    return {...input,...(input.reinforcements?{reinforcementFactor:factor,reinforcementAttackMultiplier:attackMultiplier}:{}),side,stats,maxHp:stats.hp,hp:stats.hp,energy:Math.min(rules.maxEnergy,Math.max(0,(input.energy??0)+startingEnergy)),clock:0,attacks:0,statuses:[],cooldowns:new Map()}
  })
}
export function triggerPassives(r:Runtime,u:Unit,kind:Trigger,ctx:Context){
  if(u.hp<=0)return
  for(const [i,p] of u.skills.passive.entries()){
    if(u.exile&&!p.whileExiled)continue
    if(p.trigger!==kind||(p.cause&&p.cause!==ctx.cause))continue
    if(p.targetSide==='ally'&&ctx.target?.side!==u.side)continue
    if(p.targetPosition&&ctx.target?.position!==p.targetPosition)continue
    if(p.targetHpBelow!==undefined&&(!ctx.target||ctx.target.hp<=0||ctx.target.hp/ctx.target.maxHp>=starValue(p.targetHpBelow,u.stars,u.rarity)))continue
    if(kind==='onAttack'&&((p.connectedHits?ctx.attackLanded===false:ctx.attackConnected===false&&!p.includeMissOrKill)||u.attacks%starValue(p.every??1,u.stars,u.rarity)!==0))continue
    if(kind==='onTick'&&(r.tMs===0||r.tMs%starValue(p.intervalMs??r.rules.tickMs,u.stars,u.rarity)!==0))continue
    if(p.oncePerBattle&&u.cooldowns.has(i))continue
    if(p.uniqueTargets&&ctx.target){
      const seen=(u.observedTargets??=new Map()).get(i)??new Set<string>()
      if(seen.has(ctx.target.id))continue
      seen.add(ctx.target.id);u.observedTargets.set(i,seen)
    }
    const cooldown=starValue(p.cooldownMs??0,u.stars,u.rarity)
    if((u.cooldowns.get(i)??0)>r.tMs)continue
    if(p.oncePerBattle)u.cooldowns.set(i,Infinity)
    else if(cooldown>0)u.cooldowns.set(i,r.tMs+cooldown)
    const effectContext:Context={...ctx,allowExiled:p.whileExiled,selections:new Map(),...(kind==='onTargetDeath'?{cause:'death-trigger'}:{})}
    for(const e of p.effects)r.effect(u,e,effectContext)
  }
}
function tickStatuses(r:Runtime,u:Unit){
  if(u.exile)return
  tickDebt(r,u)
  for(const s of [...u.statuses]){
    if(u.hp<=0)break
    if(s.kind==='dot'&&s.nextTick!==undefined&&s.nextTick<=r.tMs&&s.nextTick<=s.expires){
      const source=r.units.find(x=>x.id===s.sourceId)
      if(source)damage(r,source,u,mitigatedDamage(attack(source),defense(u),r.rules.damageK)*s.amount*s.stacks,'dot')
      s.nextTick+=s.interval??1000
    }
    if(s.expires<=r.tMs)remove(r,u,s)
  }
}
function act(r:Runtime,u:Unit){
  if(u.hp<=0||u.exile)return
  if(stunned(u)){u.clock=0;return}
  u.clock+=speed(u)*r.rules.tickMs/1000
  while(u.clock>=1-1e-9&&u.hp>0&&!u.exile&&!stunned(u)){
    const target=targets(r,u,'frontEnemy',{cause:u.energy>=r.rules.maxEnergy&&u.skills.ult.length?'ult':'attack'})[0]
    if(!target)return
    u.clock=Math.max(0,u.clock-1)
    if(u.energy>=r.rules.maxEnergy&&u.skills.ult.length){
      u.energy=0;emit(r,'energy',u,u,{amount:-r.rules.maxEnergy})
      emit(r,'ult',u,target)
      const ctx:Context={target,cause:'ult',selections:new Map()}
      for(const e of u.skills.ult)r.effect(u,e,ctx)
      if(!u.skills.ult.some(effect=>effect.kind==='repeatUlt'))(r.lastUlts??=new Map()).set(u.side,{sourceId:u.id,effects:u.skills.ult})
    }else{
      u.attacks++
      const missed=modifier(u,'miss')>0&&r.roll()<Math.min(1,modifier(u,'miss'))
      emit(r,'attack',u,target,{missed})
      const attackEvent=r.events[r.events.length-1]!
      const connected=!missed&&damage(r,u,target,mitigatedDamage(attack(u),defense(target),r.rules.damageK),'attack')
      if(!connected)attackEvent.missed=true
      r.trigger(u,'onAttack',{target,cause:'attack',attackConnected:connected&&target.hp>0,attackLanded:connected})
      energy(r,u,u,r.rules.attackEnergy)
      for(const s of u.statuses.filter(s=>s.kind==='summon')){
        const victim=target.hp>0&&!target.exile?target:targets(r,u,'frontEnemy',{})[0]
        if(victim&&u.hp>0)damage(r,u,victim,mitigatedDamage(attack(u),defense(victim),r.rules.damageK)*s.amount,'summon')
      }
    }
  }
}
function winner(r:Runtime):Winner|undefined{
  returnStrandedExiles(r)
  const a=r.units.filter(u=>u.side==='A'&&u.hp>0).length,b=r.units.filter(u=>u.side==='B'&&u.hp>0).length
  return !a&&!b?'timeout':!a?'B':!b?'A':undefined
}
export interface EnergyInjection { readonly tMs:number; readonly amount:number }
/** Pure deterministic battle. IDs must be globally unique; team objects are read-only. */
export function simulateBattle(teamA:BattleTeam,teamB:BattleTeam,seed:number,rules:BattleRules=defaultBattleRules,energyInjections:readonly EnergyInjection[]=[],boardEffects:readonly BoardEffect[]=[]):BattleResult{
  const units=[...init(teamA,'A',rules),...init(teamB,'B',rules)]
  if(new Set(units.map(u=>u.id)).size!==units.length)throw Error('Duplicate battle unit ID')
  let rng=seed>>>0
  const active=new Set<string>()
  const r:Runtime={units,tMs:0,rules,events:[],roll:()=>{const n=next(rng);rng=n.nextState;return n.value},trigger:(u,k,c)=>{
    const key=u.id+':'+k
    if(active.has(key))return
    active.add(key);try{triggerPassives(r,u,k,c)}finally{active.delete(key)}
  },effect:(u,e,c)=>executeEffect(r,u,e,c)}
  r.lossWindowMs=Math.max(0,...units.flatMap(u=>[...u.skills.ult,...u.skills.passive.flatMap(p=>p.effects)].flatMap(e=>e.kind==='rewind'?[starValue(e.windowMs,u.stars,u.rarity)]:[])))
  r.onDeath=u=>detonateDeathBombs(r,u)
  // Log initial state so UI can reproduce scaled max HP and initial energy.
  for(const u of units)emit(r,'energy',u,u,{amount:0})
  for(const u of units)r.trigger(u,'always',{})
  const effects=boardEffects.length?[...boardEffects].sort((a,b)=>a.tMs-b.tMs||boardEffectKinds.indexOf(a.kind)-boardEffectKinds.indexOf(b.kind)):boardEffects
  let injectionIndex=0,effectIndex=0
  let result:Winner|undefined
  for(r.tMs=rules.tickMs;r.tMs<=rules.limitMs;r.tMs+=rules.tickMs){
    const previousBombs=r.bombDetonations??0
    for(const unit of units)if(unit.temporaryUntil!==undefined&&unit.temporaryUntil<=r.tMs&&!unit.expired){unit.hp=0;unit.expired=true;emit(r,'summon',unit,unit,{removed:true})}
    updateExiles(r)
    for(const [sourceId,song] of r.sleepSongs??[]){
      const sleeping=r.units.some(enemy=>enemy.side!==song.side&&enemy.hp>0&&!enemy.exile&&enemy.statuses.some(status=>status.modifier==='sleep'&&status.sourceId===sourceId&&status.expires>=r.tMs))
      if(!sleeping){r.sleepSongs?.delete(sourceId);continue}
      if(song.nextTick<=r.tMs){
        const source=r.units.find(unit=>unit.id===sourceId)
        for(const ally of living(r,song.side))heal(r,source,ally,ally.maxHp*song.fraction)
        song.nextTick+=1000
      }
    }
    tickBombs(r)
    while(injectionIndex<energyInjections.length&&energyInjections[injectionIndex]!.tMs<=r.tMs){
      const injection=energyInjections[injectionIndex++]!
      if(injection.tMs===r.tMs&&Number.isFinite(injection.amount)&&injection.amount>0)
        for(const u of living(r,'A'))energy(r,u,u,injection.amount,true)
    }
    let struck=false
    while(effectIndex<effects.length&&effects[effectIndex]!.tMs<=r.tMs){
      const effect=effects[effectIndex++]!
      if(effect.tMs===r.tMs&&Number.isFinite(effect.amount)&&effect.amount>0){
        applyBoardEffect(r,effect)
        struck||=effect.kind==='strike'
      }
    }
    if((struck||(r.bombDetonations??0)!==previousBombs)&&(result=winner(r)))break
    const order=units.filter(u=>u.hp>0)
    // Seeded Fisher–Yates avoids systematic A-first advantage on simultaneous ticks.
    for(let i=order.length-1;i>0;i--){const j=Math.floor(r.roll()*(i+1));[order[i],order[j]]=[order[j]!,order[i]!]}
    for(const u of order)tickStatuses(r,u)
    result=winner(r);if(result)break
    for(const u of order){
      if(u.hp>0&&!u.exile&&!stunned(u))r.trigger(u,'onTick',{})
      act(r,u)
      result=winner(r);if(result)break
    }
    if(result)break
  }
  r.tMs=Math.min(r.tMs,rules.limitMs)
  result??='timeout';emit(r,'end',undefined,undefined,{winner:result})
  return {winner:result,events:r.events,durationMs:r.tMs}
}
