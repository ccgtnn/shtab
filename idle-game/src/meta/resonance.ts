import { currenciesA,economyConfig,type CurrencyA,type EconomyConfig } from './economy/config'
import type { SaveState } from './state'

type UnlockProgress=Pick<SaveState,'maxReachedChapter'|'heroes'>
export type ResonanceAction={type:'resonance-upgrade';levels:1|10}

export function initialResonanceLevel(state:UnlockProgress,config:EconomyConfig=economyConfig):number|null{
  if(state.maxReachedChapter<config.resonance.chapter)return null
  const levels=Object.values(state.heroes).map(hero=>hero.level).sort((a,b)=>b-a)
  return levels[4]??1
}

export function effectiveHeroLevel(state:Pick<SaveState,'heroes'|'squad'|'resonanceLevel'>,heroId:string){
  const ownedLevel=state.heroes[heroId]?.level??1
  return state.squad.includes(heroId)?Math.max(ownedLevel,state.resonanceLevel??1):ownedLevel
}

export function resonanceCap(state:Pick<SaveState,'heroes'>,config:EconomyConfig=economyConfig){
  const {capBase,capOwned,capMaxStars,capMaxSsr}=config.resonance
  let collection=0,maxStars=0,maxSsr=0
  for(const def of config.heroes.catalog){
    const hero=state.heroes[def.id]
    if(!hero)continue
    collection+=capOwned
    if(hero.stars!==config.heroes.rarityCap[def.rarity])continue
    maxStars+=capMaxStars
    if(def.rarity==='SSR')maxSsr+=capMaxSsr
  }
  return {base:capBase,collection,maxStars,maxSsr,cap:capBase+collection+maxStars+maxSsr}
}

export function resonanceUpgrade(state:SaveState,levels:1|10,config:EconomyConfig=economyConfig){
  const current=state.resonanceLevel
  if(current===null||state.maxReachedChapter<config.resonance.chapter)return null
  const target=Math.min(current+levels,resonanceCap(state,config).cap)
  if(target<=current)return null

  const {prices,growth,priceAnchor}=config.resonance
  const cost:Record<CurrencyA,number>={credits:0,heroXp:0,essence:0}
  for(let level=current;level<target;level++){
    const factor=growth**(level-priceAnchor)
    for(const key of currenciesA)cost[key]+=Math.ceil(prices[key]*factor)
  }
  return {target,levels:target-current,cost,affordable:currenciesA.every(key=>state.balances[key]>=cost[key])}
}

export function applyResonanceAction(draft:SaveState,cmd:ResonanceAction,config:EconomyConfig){
  if(cmd.levels!==1&&cmd.levels!==10||draft.resonanceLevel===null)return 'INVALID_COMMAND'
  const quote=resonanceUpgrade(draft,cmd.levels,config)
  if(!quote)return 'MAX_LEVEL'
  if(!quote.affordable)return 'INSUFFICIENT_RESOURCES'
  for(const key of currenciesA)draft.balances[key]-=quote.cost[key]
  draft.resonanceLevel=quote.target
}
