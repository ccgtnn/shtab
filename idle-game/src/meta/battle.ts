import { normalizeBattleSpeed } from './battle-tempo'
import { next,type BattleTeam,type BattleUnitInput,type HeroIdentity,type Position } from '../core'
import { simulateBattle } from '../engines'
import { economyConfig,type EconomyConfig } from './economy/config'
import { equipmentStats } from './equipment'
import type { SaveState } from './state'
import { heroDefinition,heroStats,zeroInvestment } from './heroes'

export interface HeroWinRate { id:string; name:string; played:number; wins:number; winRate:number }
export interface BalanceReport {
  solo: {id:string; wins:number; losses:number; timeouts:number}[]
  randomMatches:number; randomTimeouts:number; rates:HeroWinRate[]
  mirrorMatches:number; mirrorFinished:number; mirrorFinishRate:number
}
export const positionFor=(hero:HeroIdentity):Position=>hero.role==='tank'||hero.role==='fighter'?'front':'back'
/** Converts catalog progression to an engine input. Combat IDs are unique per side/slot. */
export function battleUnit(id:string,level:number,stars:number,combatId:string,config:EconomyConfig=economyConfig,state?:SaveState):BattleUnitInput {
  const hero=heroDefinition(id,config)
  if(!hero?.skills)throw Error('Missing battle skills: '+id)
  const stats=heroStats(hero,{level,stars,breakthroughs:[],invested:zeroInvestment()},config)
  return {id:combatId,heroId:id,rarity:hero.rarity,faction:hero.faction,position:positionFor(hero),stats:state?equipmentStats(stats,state,id,config):stats,stars,skills:hero.skills}
}
export function runBalance(config:EconomyConfig=economyConfig,seed=20261207):BalanceReport{
  const fight=(a:BattleTeam,b:BattleTeam,seed:number)=>{
    const {teamA,teamB}=normalizeBattleSpeed(a.units,b.units,config)
    return simulateBattle({...a,units:teamA},{...b,units:teamB},seed,rules)
  }
  const catalog=config.heroes.catalog
  const rules={...config.battle,faction:config.heroes.factionBonus}
  let rng=seed>>>0
  const word=()=>{const d=next(rng);rng=d.nextState;return Math.floor(d.value*4294967296)}
  const shuffle=<T>(list:readonly T[])=>{
    const result=[...list]
    for(let i=result.length-1;i>0;i--){const j=word()%(i+1);[result[i],result[j]]=[result[j]!,result[i]!]}
    return result
  }
  const team=(ids:readonly string[],side:'A'|'B'):BattleTeam=>({units:ids.map((id,i)=>battleUnit(id,30,1,side+'-'+i,config))})
  const rare=catalog.filter(h=>h.rarity==='R').map(h=>h.id)
  const solo=catalog.filter(h=>h.rarity==='SSR').map(h=>{
    const record={id:h.id,wins:0,losses:0,timeouts:0}
    // Exactly five different R heroes on each of 64 seeded trials.
    if(rare.length<5)throw Error('Balance requires at least five distinct R heroes')
    for(let i=0;i<64;i++){
      const result=fight(team([h.id],'A'),team(shuffle(rare).slice(0,5),'B'),word())
      if(result.winner==='A')record.wins++
      else if(result.winner==='B')record.losses++
      else record.timeouts++
    }
    return record
  })
  const front=catalog.filter(h=>positionFor(h)==='front').map(h=>h.id)
  const back=catalog.filter(h=>positionFor(h)==='back').map(h=>h.id)
  const rates=catalog.map(h=>({id:h.id,name:h.name,played:0,wins:0,winRate:0}))
  const sample=()=>{
    const f=shuffle(front),b=shuffle(back)
    return [[...f.slice(0,2),...b.slice(0,3)],[...f.slice(2,4),...b.slice(3,6)]] as const
  }
  let randomTimeouts=0,mirrorFinished=0
  for(let i=0;i<200;i++){
    const [a,b]=sample(),result=fight(team(a,'A'),team(b,'B'),word())
    if(result.winner==='timeout')randomTimeouts++
    for(const row of rates){
      const side=a.includes(row.id)?'A':b.includes(row.id)?'B':null
      if(side){row.played++;if(result.winner===side)row.wins++}
    }
  }
  for(let i=0;i<200;i++){
    const [a]=sample()
    const result=fight(team(a,'A'),team(a,'B'),word())
    if(result.winner!=='timeout'&&result.durationMs<rules.limitMs)mirrorFinished++
  }
  for(const row of rates)row.winRate=row.played?row.wins/row.played:0
  return {solo,randomMatches:200,randomTimeouts,rates,mirrorMatches:200,mirrorFinished,mirrorFinishRate:mirrorFinished/200}
}
