import { currencies, economyConfig, type EconomyConfig } from './economy/config'
import { addDrop, rollEquipment } from './equipment'
import type { SaveState } from './state'
export type SandboxAction =
  | {type:'sandbox-chapter';chapter:number}
  | {type:'sandbox-level';level:number}
  | {type:'sandbox-resources'}
  | {type:'sandbox-equipment'}
export function applySandboxAction(state:SaveState,command:SandboxAction,config:EconomyConfig=economyConfig) {
  switch(command.type) {
    case 'sandbox-chapter':
      if(![10,25,40,55,70,90].includes(command.chapter))return false
      state.maxReachedChapter=command.chapter+1
      state.campaign={chapter:command.chapter+1,stage:1}
      break
    case 'sandbox-level':
      if(!Number.isInteger(command.level)||command.level<1||command.level>config.heroes.maxLevel)return false
      for(const id of state.squad) {
        const hero=id?state.heroes[id]:undefined
        if(hero) {
          hero.level=Math.max(hero.level,command.level)
          hero.breakthroughs=Array.from({length:Math.floor((hero.level-1)/config.heroes.breakthroughEvery)},(_,i)=>(i+1)*config.heroes.breakthroughEvery)
        }
      }
      break
    case 'sandbox-resources':
      for(const currency of currencies)state.balances[currency]+=100000
      state.equipment.equipXp+=100000
      break
    case 'sandbox-equipment':
      state.equipment.lastDrops=[]
      for(let i=0;i<20;i++)addDrop(state,rollEquipment(state.equipment,state.maxReachedChapter,'common',config),config)
      break
  }
  return true
}
