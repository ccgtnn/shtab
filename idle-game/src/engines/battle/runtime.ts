import type { BattleEvent,BattleRules,BattleUnitInput,Effect,Modifier,Side } from '../../core'

export interface Status {
  energyOnBlock?:number
  order?:number; focusSide?:Side; healingDamageCap?:number; deferral?:{key:string;intervalMs:number;ticks:number}
  key:string; sourceId:string; kind:'buff'|'debuff'|'control'|'dot'|'summon'|'shield'; modifier?:Modifier|'stun'|'sleep'
  amount:number; stacks:number; expires:number; nextTick?:number; interval?:number; lowHpBonus?:number; targetHpBelow?:number; speedBonus?:number; condition?:'shielded'; shieldBurst?:{fraction:number;cap:number}; absorbed?:number
}
export interface Debt {sourceId?:string;remaining:number;share:number;ticks:number;nextTick:number;intervalMs:number;key:string}
export interface Bomb {key:string;expires:number;attack:number;multiplier:number;stunMs:number}
export interface HpLoss {tMs:number;amount:number;used:boolean}
export interface Unit extends BattleUnitInput {
  reinforcementFactor?:number; reinforcementAttackMultiplier?:number;
  temporaryUntil?:number; expired?:boolean; revivals?:Set<string>;
  bombs?:Bomb[]; hpLosses?:HpLoss[]
  debts?:Debt[]; observedTargets?:Map<number,Set<string>>
  survivesHit?:boolean
  exile?:{until:number;sourceId:string;attack:number;multiplier:number}
  boardRage?:number
  side:Side; maxHp:number; hp:number; energy:number; clock:number; attacks:number; statuses:Status[]; cooldowns:Map<number,number>
}
export interface Context {
  power?:number; copiedUlt?:boolean;
  allowExiled?:boolean; dispelled?:Map<string,number>
  target?:Unit; attacker?:Unit; damage?:number; cause?:string; deadStatuses?:readonly Status[]; gained?:Status; attackConnected?:boolean; attackLanded?:boolean; selections?:Map<string,Unit[]>
}
export interface Runtime {
  bombSerial?:number; bombDetonations?:number; lossWindowMs?:number; onDeath?:(u:Unit)=>void
  sleepSongs?:Map<string,{fraction:number;nextTick:number;side:Side}>;
  summonSerial?:number; lastUlts?:Map<Side,{sourceId:string;effects:readonly Effect[]}>;
  statusSerial?:number
  units:Unit[]; tMs:number; rules:BattleRules; events:BattleEvent[]; roll:()=>number
  trigger:(unit:Unit,trigger:import('../../core').Trigger,context:Context)=>void
  effect:(unit:Unit,effect:Effect,context:Context)=>void
}
export const living=(r:Runtime,side:Side)=>r.units.filter(u=>u.side===side&&u.hp>0&&!u.exile)
export const enemy=(side:Side):Side=>side==='A'?'B':'A'
export const pick=<T>(r:Runtime,items:readonly T[]):T|undefined=>items.length?items[Math.floor(r.roll()*items.length)]:undefined
export const shieldTotal=(u:Unit)=>u.statuses.filter(s=>s.kind==='shield').reduce((n,s)=>n+s.amount,0)
export function emit(r:Runtime,type:BattleEvent['type'],source?:Unit,target?:Unit,extra:Partial<BattleEvent>={}){
  r.events.push({tMs:r.tMs,type,...(source?{sourceId:source.id}:{}),...(target?{targetId:target.id,hp:target.hp,maxHp:target.maxHp,energy:target.energy,shield:shieldTotal(target)}:{}),...extra})
}
export const stunned=(u:Unit)=>u.statuses.some(s=>s.modifier==='stun'||s.modifier==='sleep')
export const modifier=(u:Unit,key:Modifier)=>u.statuses.filter(s=>s.modifier===key&&(!s.condition||shieldTotal(u)>0)).reduce((n,s)=>n+s.amount*s.stacks,0)
export const attack=(u:Unit)=>u.stats.attack*Math.max(0,1+modifier(u,'attack'))*(1+(u.boardRage??0))
export const defense=(u:Unit)=>u.stats.defense*Math.max(0,1+modifier(u,'defense'))
export const speed=(u:Unit)=>u.stats.attackSpeed*Math.max(0,1+modifier(u,'attackSpeed')+u.statuses.filter(s=>s.kind==='summon').reduce((n,s)=>n+(s.speedBonus??0),0))
export function energy(r:Runtime,source:Unit,target:Unit,amount:number,allowStunned=false){
  if(target.hp<=0||target.exile||target.statuses.some(s=>s.modifier==='sleep')||(!allowStunned&&stunned(target)))return
  if(amount>0)amount*=Math.max(0,1+modifier(target,'energyGain'))
  const before=target.energy
  target.energy=Math.max(0,Math.min(r.rules.maxEnergy,before+amount))
  if(target.energy!==before)emit(r,'energy',source,target,{amount:target.energy-before})
}
export function remove(r:Runtime,u:Unit,status:Status,suppressBurst=false){
  const i=u.statuses.indexOf(status);if(i<0)return
  u.statuses.splice(i,1)
  emit(r,'status-remove',r.units.find(s=>s.id===status.sourceId),u,{status:status.key,stacks:status.stacks})
  if(status.kind==='shield'){
    emit(r,'shield',undefined,u,{amount:-status.amount})
    const enemies=living(r,enemy(u.side))
    if(!suppressBurst&&status.shieldBurst&&enemies.length){
      const amount=Math.min((status.absorbed??0)*status.shieldBurst.fraction/enemies.length,status.shieldBurst.cap)
      for(const target of enemies)damage(r,u,target,amount,'shield-burst',false,false)
    }
  }
}
export function add(r:Runtime,source:Unit,target:Unit,status:Status,maxStacks=1,notify=true,allowExiled=false){
  if(target.hp<=0||target.exile&&!allowExiled)return
  if(status.modifier==='illusion')for(const old of [...target.statuses])if(old.modifier==='illusion')remove(r,target,old,true)
  status.order=r.statusSerial=(r.statusSerial??0)+1
  const old=target.statuses.find(s=>s.key===status.key&&s.sourceId===status.sourceId&&s.kind===status.kind)
  if(old){
    status.stacks=Math.min(maxStacks,old.stacks+status.stacks)
    if(old.nextTick!==undefined)status.nextTick=old.nextTick
    target.statuses.splice(target.statuses.indexOf(old),1,status)
  }else{
    status.stacks=Math.min(maxStacks,status.stacks)
    target.statuses.push(status)
  }
  if(status.modifier==='stun'||status.modifier==='sleep')target.clock=0
  emit(r,'status-add',source,target,{status:status.key,amount:status.amount,stacks:status.stacks,expiresAtMs:status.expires<Infinity?status.expires:undefined})
  if(notify&&status.kind==='buff')for(const e of living(r,enemy(target.side)))r.trigger(e,'onEnemyBuffGained',{target,gained:status})
}
export function heal(r:Runtime,source:Unit|undefined,target:Unit,amount:number,boardEffect?:BattleEvent['boardEffect']){
  if(target.hp<=0||target.exile)return
  const reduction=modifier(target,'healingReceived')
  if(reduction!==0)amount*=Math.max(0,1+reduction)
  const reversal=target.statuses.filter(s=>s.modifier==='reverseHealing').sort((a,b)=>b.amount-a.amount)[0]
  if(reversal){
    const dealer=r.units.find(u=>u.id===reversal.sourceId)
    damage(r,dealer,target,Math.min(amount*reversal.amount,target.maxHp*(reversal.healingDamageCap??1)),'healing-reversal',false,false)
    return
  }
  const gain=Math.max(0,Math.min(target.maxHp-target.hp,amount))
  target.hp+=gain
  if(gain>0)emit(r,'heal',source,target,{amount:gain,...(boardEffect?{boardEffect}:{})})
}
export const mitigatedDamage=(atk:number,def:number,k:number)=>atk<=0?0:atk*k/(k+def/atk)
function weakest(r:Runtime,allies:Unit[]){
  const minimum=Math.min(...allies.map(u=>u.hp/u.maxHp))
  return pick(r,allies.filter(u=>u.hp/u.maxHp===minimum))
}
export function damage(r:Runtime,source:Unit|undefined,target:Unit,amount:number,cause:string,allowRedirect=true,allowReflect=true){
  if(target.hp<=0||target.exile)return false
  if(amount<=0)return true
  const directHit=cause==='attack'||cause==='ult'||cause==='effect'||cause==='summon'||cause==='counter'
  if(directHit){
    const illusion=target.statuses.find(s=>s.modifier==='illusion')
    if(illusion){remove(r,target,illusion);if(illusion.energyOnBlock)energy(r,target,target,illusion.energyOnBlock,true);return false}
  }
  if(cause==='attack'&&source&&!stunned(target)){
    const dodge=Math.min(.6,Math.max(0,modifier(target,'dodge')))
    if(dodge>0&&r.roll()<dodge){r.trigger(target,'onDodge',{attacker:source,target:source,cause:'counter'});return false}
  }
  if(cause==='debt'||cause==='healing-reversal'){applyHpLoss(r,source,target,amount,cause,true);return true}
  // The conditional multiplier is evaluated before any shield is consumed.
  if(source&&cause!=='redirect'&&cause!=='reflect'&&shieldTotal(target)>0){
    const bonus=modifier(source,'shieldDamage')
    if(bonus!==0)amount*=Math.max(0,1+bonus)
  }
  if(source&&directHit){
    const bonus=source.statuses.filter(s=>s.modifier==='lowHpDamage'&&target.hp/target.maxHp<(s.targetHpBelow??0))
      .reduce((sum,s)=>sum+s.amount*s.stacks,0)
    if(bonus!==0)amount*=Math.max(0,1+bonus)
  }
  if(source&&target.position==='back'&&cause!=='reflect'&&cause!=='redirect'){
    const bonus=modifier(source,'backRowDamage')
    if(bonus!==0)amount*=Math.max(0,1+bonus)
  }
  // Redirect before shield/HP, once per hit. Strongest available guard wins.
  if(allowRedirect){
    const guards=living(r,target.side).filter(u=>u!==target&&modifier(u,'redirect')>0&&
      weakest(r,living(r,target.side).filter(a=>a!==u))===target)
    const best=Math.max(0,...guards.map(u=>Math.max(...u.statuses.filter(s=>s.modifier==='redirect').map(s=>s.amount))))
    const guard=best>0?pick(r,guards.filter(u=>u.statuses.some(s=>s.modifier==='redirect'&&s.amount===best))):undefined
    if(guard){const part=amount*Math.min(1,best);damage(r,source,guard,part,'redirect',false,false);amount-=part}
  }
  const reflect=modifier(target,'reflect')
  let modified=cause==='board'||cause==='shield-burst'?amount:amount*Math.max(0,1+modifier(target,'damageTaken'))
  // Preserve historical tile rules; only the new focus vulnerability extends them.
  if(cause==='board'){
    const focus=target.statuses.filter(s=>s.focusSide).reduce((sum,s)=>sum+s.amount*s.stacks,0)
    if(focus!==0)modified*=Math.max(0,1+focus)
  }
  let remaining=absorbShield(r,source,target,modified)
  // React to the connected hit even when shield absorbed all of it or it is lethal.
  // Its incoming amount is already determined; derived damage and DoT do not trigger this.
  if(directHit)
    r.trigger(target,'onAttacked',{target,attacker:source,damage:Math.min(target.hp,remaining),cause})
  if(target.hp<=0||target.exile)return false
  const deferral=target.statuses.filter(s=>s.modifier==='deferDamage'&&s.deferral).sort((a,b)=>b.amount-a.amount)[0]
  if(deferral&&remaining>0){
    const deferred=remaining*Math.min(1,Math.max(0,deferral.amount))
    if(deferred>0)addDebt(r,source,target,deferred,deferral.deferral!)
    remaining-=deferred
  }
  const hpLoss=applyHpLoss(r,source,target,remaining,cause)
  if(allowReflect&&source&&source.hp>0&&source.position==='front'&&cause!=='reflect'&&cause!=='redirect'){
    const reflected=reflect*hpLoss
    if(reflected>0)damage(r,target,source,reflected,'reflect',false,false)
  }
  return true
}

/** The only HP-loss/kill path. Direct losses retain death/Phoenix, never hit reactions. */
function applyHpLoss(r:Runtime,source:Unit|undefined,target:Unit,amount:number,cause:string,direct=false){
  let hpLoss=Math.min(target.hp,amount)
  if(hpLoss>=target.hp)for(const ally of living(r,target.side)){
    if(ally===target)continue
    r.trigger(ally,'onAllyLethal',{target,attacker:source,damage:hpLoss,cause})
    if(target.survivesHit){delete target.survivesHit;hpLoss=Math.min(hpLoss,target.hp-1);break}
  }
  target.hp-=hpLoss
  recordHpLoss(r,target,hpLoss)
  emit(r,'damage',source,target,{amount:hpLoss,cause,...(cause==='board'?{boardEffect:'strike' as const}:{})})
  if(hpLoss>0&&!direct&&target.hp>0)for(const ally of living(r,target.side))if(ally!==target)r.trigger(ally,'onAllySurvivedHit',{target,attacker:source,damage:hpLoss,cause})
  if(hpLoss>0){
    if(!direct&&cause!=='board')energy(r,source??target,target,hpLoss/target.maxHp*100*r.rules.damageEnergyPerPercent)
    if(!direct&&source&&source.hp>0&&cause!=='reflect'&&cause!=='redirect'){
      const steal=source.statuses.filter(s=>s.modifier==='lifesteal').reduce((n,s)=>n+s.amount+(s.lowHpBonus??0)*Math.max(0,1-2*source.hp/source.maxHp),0)
      if(steal>0)heal(r,source,source,hpLoss*steal)
    }
  }
  if(target.hp===0){
    const deadStatuses=[...target.statuses]
    emit(r,'death',source,target)
    for(const s of [...target.statuses])remove(r,target,s,direct)
    clearDebt(r,target)
    for(const observer of r.units)r.trigger(observer,'onAnyDeath',{target,attacker:source,cause})
    if(!direct&&source&&source.hp>0)r.trigger(source,'onTargetDeath',{target,damage:hpLoss,cause,deadStatuses})
    r.onDeath?.(target)
  }else if(hpLoss>0&&!direct&&cause!=='board')r.trigger(target,'onHitTaken',{target,attacker:source,damage:hpLoss,cause})
  if(hpLoss>0&&!direct&&cause!=='board')for(const ally of living(r,target.side))if(ally!==target)r.trigger(ally,'onAllyDamaged',{target,attacker:source,damage:hpLoss,cause})
  return hpLoss
}

export function absorbShield(r:Runtime,source:Unit|undefined,target:Unit,amount:number){
  let remaining=amount
  for(const s of [...target.statuses]){
    if(s.kind!=='shield'||remaining<=0)continue
    const absorbed=Math.min(s.amount,remaining)
    s.amount-=absorbed;remaining-=absorbed
    if(s.shieldBurst)s.absorbed=(s.absorbed??0)+absorbed
    emit(r,'shield',source,target,{amount:-absorbed,status:s.key})
    if(s.amount<=0)remove(r,target,s)
  }
  return remaining
}

export function returnExile(r:Runtime,u:Unit){
  const exile=u.exile
  if(!exile)return
  delete u.exile
  emit(r,'status-remove',r.units.find(s=>s.id===exile.sourceId),u,{status:'exile'})
  const source=r.units.find(s=>s.id===exile.sourceId)
  damage(r,source,u,mitigatedDamage(exile.attack,defense(u),r.rules.damageK)*exile.multiplier,'exile',false,false)
}
export function updateExiles(r:Runtime){
  for(const u of r.units)if(u.exile){
    for(const bomb of u.bombs??[]){
      bomb.expires+=r.rules.tickMs
      emit(r,'status-add',u,u,{status:bomb.key,stacks:1,expiresAtMs:bomb.expires})
    }
    for(const debt of u.debts??[])debt.nextTick+=r.rules.tickMs
    for(const status of u.statuses){
      if(status.expires<Infinity)status.expires+=r.rules.tickMs
      if(status.nextTick!==undefined)status.nextTick+=r.rules.tickMs
    }
    if(u.exile.until<=r.tMs||!living(r,u.side).length)returnExile(r,u)
  }
}
export function returnStrandedExiles(r:Runtime){
  for(const side of ['A','B'] as const)if(!living(r,side).length)
    for(const u of r.units)if(u.side===side&&u.hp>0&&u.exile)returnExile(r,u)
}

function debtTotal(u:Unit){return (u.debts??[]).reduce((sum,debt)=>sum+debt.remaining,0)}
function debtCounter(r:Runtime,u:Unit,key:string){
  const total=debtTotal(u)
  emit(r,total>0?'status-add':'status-remove',u,u,{status:key,amount:total,stacks:Math.ceil(total)})
}
function addDebt(r:Runtime,source:Unit|undefined,u:Unit,amount:number,rule:{key:string;intervalMs:number;ticks:number}){
  const ticks=Math.max(1,rule.ticks)
  ;(u.debts??=[]).push({sourceId:source?.id,remaining:amount,share:amount/ticks,ticks,nextTick:r.tMs+rule.intervalMs,intervalMs:rule.intervalMs,key:rule.key})
  debtCounter(r,u,rule.key)
}
export function clearDebt(r:Runtime,u:Unit){
  const total=debtTotal(u),key=u.debts?.[0]?.key
  if(u.debts)u.debts=[]
  if(key)debtCounter(r,u,key)
  return total
}
export function tickDebt(r:Runtime,u:Unit){
  for(const debt of [...(u.debts??[])]){
    if(u.hp<=0||u.exile)break
    if(debt.nextTick>r.tMs)continue
    const share=debt.ticks===1?debt.remaining:Math.min(debt.share,debt.remaining)
    debt.remaining=Math.max(0,debt.remaining-share);debt.ticks--;debt.nextTick+=debt.intervalMs
    u.debts=u.debts!.filter(d=>d.ticks>0)
    debtCounter(r,u,debt.key)
    damage(r,r.units.find(source=>source.id===debt.sourceId),u,share,'debt',false,false)
  }
}

export function recordHpLoss(r:Runtime,u:Unit,amount:number){
  if(!r.lossWindowMs||amount<=0)return
  u.hpLosses=(u.hpLosses??[]).filter(loss=>loss.tMs>=r.tMs-r.lossWindowMs!)
  u.hpLosses.push({tMs:r.tMs,amount,used:false})
}
export function rewind(r:Runtime,source:Unit,target:Unit,fraction:number,windowMs:number,cap:number){
  const eligible=(target.hpLosses??[]).filter(loss=>!loss.used&&loss.tMs>=r.tMs-windowMs)
  const lost=eligible.reduce((sum,loss)=>sum+loss.amount,0)
  // A loss event can be sampled by rewind once, including capped or cursed healing.
  for(const loss of eligible)loss.used=true
  if(lost<=0)return
  emit(r,'status-add',source,target,{status:'rewind',stacks:1,expiresAtMs:r.tMs+600})
  heal(r,source,target,Math.min(lost*fraction,target.maxHp*cap))
}
