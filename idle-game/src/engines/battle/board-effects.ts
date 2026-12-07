import type { BoardEffect } from '../../core'
import { absorbShield,add,emit,energy,heal,living,remove,type Runtime } from './runtime'

export function applyBoardEffect(r:Runtime,effect:BoardEffect){
  const {kind,amount}=effect
  const allies=living(r,'A')
  switch(kind){
    case 'energy':
      for(const unit of allies)energy(r,unit,unit,amount,true)
      break
    case 'rage':
      for(const unit of allies){
        unit.boardRage=(unit.boardRage??0)+amount/100
        emit(r,'status-add',undefined,unit,{status:'board-rage',amount,boardEffect:kind})
      }
      break
    case 'shield':
      for(const unit of allies){
        const existing=unit.statuses.find(s=>s.key==='board-shield'&&s.sourceId===unit.id)
        const points=unit.maxHp*amount/100
        add(r,unit,unit,{key:'board-shield',kind:'shield',sourceId:unit.id,amount:(existing?.amount??0)+points,
          expires:Infinity,stacks:1},1,false)
        emit(r,'shield',undefined,unit,{amount:points,boardEffect:kind})
      }
      break
    case 'heal': {
      const target=allies.reduce<typeof allies[number]|undefined>((lowest,unit)=>
        !lowest||unit.hp/unit.maxHp<lowest.hp/lowest.maxHp?unit:lowest,undefined)
      if(target)heal(r,undefined,target,target.maxHp*amount/100,kind)
      break
    }
    case 'strike':
      for(const unit of living(r,'B')){
        const remaining=absorbShield(r,undefined,unit,unit.maxHp*amount/100)
        const loss=Math.min(unit.hp,remaining)
        unit.hp-=loss
        emit(r,'damage',undefined,unit,{amount:loss,cause:'board',boardEffect:kind})
        if(unit.hp===0){
          emit(r,'death',undefined,unit)
          for(const status of [...unit.statuses])remove(r,unit,status)
        }
      }
      break
  }
}
