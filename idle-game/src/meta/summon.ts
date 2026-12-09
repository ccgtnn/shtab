import { isSummonOnly,availableBeyond } from './beyond'
import { activeSeason } from './events'
import { next, type GameDay,type HeroIdentity, type Rarity, type HeroGrantOutcome } from '../core'
import { economyConfig, type EconomyConfig } from './economy/config'
import { grant, heroDefinition } from './heroes'
import type { SaveState } from './state'

export type SummonAction =
  | {type:'summon-1'|'summon-10'|'summon-starter'|'summon-free'}
  | {type:'wishlist-set';ids:string[]}
  | {type:'shard-buy';id:string}
export type SummonError = 'INVALID_COMMAND'|'INSUFFICIENT_RESOURCES'|'STARTER_USED'
export interface SummonCursor { rng:number; pity:number }
export const baseRarity=(roll:number,config:EconomyConfig=economyConfig):Rarity|'beyond'=>{
  const {R,SR,SSR}=config.summon.chances
  return roll<R?'R':roll<R+SR?'SR':roll<R+SR+SSR?'SSR':'beyond'
}
export function drawSummon(cursor:SummonCursor,wishlist:readonly string[],config:EconomyConfig=economyConfig,day?:GameDay,maxReachedChapter=1) {
  let rng=cursor.rng
  const roll=()=>{const draw=next(rng);rng=draw.nextState;return draw.value}
  let rarity=cursor.pity>=config.summon.pityLimit-1?'SSR':baseRarity(roll(),config)
  const eligible=new Set(availableBeyond(maxReachedChapter).map(h=>h.id))
  if(rarity==='beyond'&&!config.heroes.catalog.some(h=>eligible.has(h.id)))rarity='R'
  const pool=config.heroes.catalog.filter(h=>rarity==='beyond'?eligible.has(h.id):h.rarity===rarity&&!isSummonOnly(h.id))
  const wishes=rarity==='SSR'?pool.filter(h=>wishlist.includes(h.id)):[]
  const wishlistSelected=wishes.length>0&&roll()<config.summon.wishlistChance
  const candidates=wishlistSelected?wishes:pool
  const season=activeSeason(day,config)
  const weights=candidates.map(hero=>rarity==='SSR'&&hero.faction===season.faction?season.ssrWeight:1)
  let selection=roll()*weights.reduce((sum,weight)=>sum+weight,0)
  const hero=candidates.find((_,index)=>{selection-=weights[index]!;return selection<0})
  if(!hero)throw Error('Empty summon rarity pool')
  return {hero,wishlistSelected,cursor:{rng,pity:rarity==='SSR'||rarity==='beyond'?0:cursor.pity+1}}
}
export function validWishlist(ids:readonly string[],config:EconomyConfig=economyConfig) {
  return ids.length<=config.summon.wishlistLimit&&new Set(ids).size===ids.length&&ids.every(id=>config.heroes.catalog.some(h=>h.id===id&&h.rarity==='SSR'&&!isSummonOnly(h.id)))
}
// Preserve first appearances; replace the latest redundant copies. Prefer the
// same rarity when possible. The first SSR (including a pity hit) is never lost.
export function repairStarter(draws:readonly HeroIdentity[],config:EconomyConfig=economyConfig):HeroIdentity[] {
  const result=[...draws],catalog=config.heroes.catalog
  const unique=()=>new Set(result.map(h=>h.id))
  const replace=(requireRare:boolean)=>{
    const seen=unique()
    for(let i=result.length-1;i>=0;i--){
      const old=result[i]!
      if(!result.slice(0,i).some(h=>h.id===old.id))continue
      const available=catalog.filter(h=>!isSummonOnly(h.id)&&!seen.has(h.id)&&(!requireRare||h.rarity!=='R'))
      const candidate=available.find(h=>h.rarity===old.rarity)??available.find(h=>h.rarity==='SR')??available[0]
      if(candidate){result[i]=candidate;return true}
    }
    return false
  }
  if(!result.some(h=>h.rarity!=='R')&&!replace(true))throw Error('Cannot guarantee starter rarity')
  while(unique().size<config.summon.starterUnique)if(!replace(false))throw Error('Cannot guarantee starter diversity')
  if(config.summon.starterBalanced){
    const roles=(list:readonly HeroIdentity[])=>{
      const distinct=[...new Map(list.map(h=>[h.id,h])).values()]
      const front=distinct.filter(h=>h.role==='tank'||h.role==='fighter')
      const back=distinct.filter(h=>!front.includes(h))
      return Number(front.length>=2)+Number(back.length>=3)+Number(front.some(h=>h.role==='tank'))+Number(back.some(h=>h.role==='support'))+Number(back.some(h=>h.role==='mage'||h.role==='shooter'))
    }
    // Fill missing roles by changing as few pulls as possible. Never discard
    // the last copy of an SSR already drawn, or reduce starter diversity/rarity.
    while(roles(result)<5){
      const oldScore=roles(result)
      let best:{index:number;hero:HeroIdentity;score:number}|undefined
      for(let i=result.length-1;i>=0;i--){
        const old=result[i]!
        if(old.rarity==='SSR'&&result.filter(h=>h.id===old.id).length===1)continue
        for(const hero of catalog){
          if(hero.rarity==='SSR'||result.some(h=>h.id===hero.id))continue
          const candidate=[...result];candidate[i]=hero
          if(new Set(candidate.map(h=>h.id)).size<config.summon.starterUnique||!candidate.some(h=>h.rarity!=='R'))continue
          const score=roles(candidate)
          if(score>oldScore&&(!best||score>best.score))best={index:i,hero,score}
        }
      }
      if(!best)throw Error('Cannot guarantee starter formation')
      result[best.index]=best.hero
    }
  }
  return result
}
// Mutates only the private applyCommand draft; nothing is committed on error.
export function applySummonAction(draft:SaveState,cmd:SummonAction,config:EconomyConfig,day?:GameDay):SummonError|undefined {
  const c=config.summon
  if(cmd.type==='wishlist-set'){
    if(!validWishlist(cmd.ids,config))return 'INVALID_COMMAND'
    draft.wishlist=[...cmd.ids]
    return
  }
  if(cmd.type==='shard-buy'){
    if(!draft.wishlist.includes(cmd.id)||!validWishlist(draft.wishlist,config))return 'INVALID_COMMAND'
    if(draft.shards<c.shardCost)return 'INSUFFICIENT_RESOURCES'
    const def=heroDefinition(cmd.id,config)
    if(!def)return 'INVALID_COMMAND'
    draft.shards-=c.shardCost
    const result=grant(draft,def,config)
    if(!result.ok)return 'INVALID_COMMAND'
    return
  }
  const starter=cmd.type==='summon-starter',free=cmd.type==='summon-free',count=cmd.type==='summon-1'||free?1:c.batchSize
  if(free&&draft.freeSummons<1)return 'INSUFFICIENT_RESOURCES'
  if(starter&&draft.starterSummonUsed)return 'STARTER_USED'
  const cost=starter||free?0:count===1?c.singleCost:c.batchCost
  if(draft.balances.crystals<cost)return 'INSUFFICIENT_RESOURCES'
  let cursor={rng:draft.summonRng,pity:draft.summonPity}
  const draws:HeroIdentity[]=[]
  for(let i=0;i<count;i++){
    const drawn=drawSummon(cursor,draft.wishlist,config,day,draft.maxReachedChapter)
    cursor=drawn.cursor;draws.push(drawn.hero)
  }
  const final=starter?repairStarter(draws,config):draws
  let pity=draft.summonPity
  const outcomes:HeroGrantOutcome[]=[]
  for(const h of final){
    const def=heroDefinition(h.id,config)
    if(!def)return 'INVALID_COMMAND'
    const granted=grant(draft,def,config,'summon')
    if(!granted.ok)return 'INVALID_COMMAND'
    outcomes.push({id:h.id,kind:granted.value})
    pity=h.rarity==='SSR'?0:pity+1
  }
  if(free)draft.freeSummons--
  draft.balances.crystals-=cost
  draft.summonRng=cursor.rng
  draft.summonPity=pity
  draft.lastSummon=outcomes
  if(starter)draft.starterSummonUsed=true
}
