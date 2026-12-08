import { add,attack,damage,defense,emit,enemy,living,mitigatedDamage,type Bomb,type Runtime,type Unit } from './runtime'

/** Bombs are independent runtime timers, not removable buffs or persistent save data. */
export function plantBomb(r:Runtime,u:Unit,multiplier:number,delayMs:number,stunMs:number){
 const bomb:Bomb={key:'bomb:'+(r.bombSerial=(r.bombSerial??0)+1),expires:r.tMs+delayMs,attack:attack(u),multiplier,stunMs}
 ;(u.bombs??=[]).push(bomb)
 emit(r,'status-add',u,u,{status:bomb.key,stacks:1,expiresAtMs:bomb.expires})
}
function explode(r:Runtime,u:Unit,bomb:Bomb,half:boolean){
 if(!u.bombs?.includes(bomb))return
 r.bombDetonations=(r.bombDetonations??0)+1
 u.bombs=u.bombs.filter(b=>b!==bomb)
 emit(r,'status-remove',u,u,{status:bomb.key})
 for(const target of living(r,enemy(u.side))){
  const hit=damage(r,u,target,mitigatedDamage(bomb.attack,defense(target),r.rules.damageK)*bomb.multiplier*(half ? .5 : 1),'ult')
  if(hit&&!half&&bomb.stunMs>0&&target.hp>0&&!target.exile)add(r,u,target,{key:'bomb-stun',kind:'control',modifier:'stun',sourceId:u.id,amount:1,stacks:1,expires:r.tMs+bomb.stunMs},1,false)
 }
}
export function detonateDeathBombs(r:Runtime,u:Unit){
 for(const bomb of [...(u.bombs??[])])explode(r,u,bomb,true)
}
export function tickBombs(r:Runtime){
 for(const u of r.units)if(!u.exile)for(const bomb of [...(u.bombs??[])])if(bomb.expires<=r.tMs)explode(r,u,bomb,false)
}
