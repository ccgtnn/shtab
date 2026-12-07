import { dayOrdinal, next, type GameDay } from '../core'
import { enemyGrowth, enemyTeam, playerTeam, replayCampaignBattle, validSquad } from './campaign'
import { economyConfig, hourlyRate, zeroAmounts, type EconomyConfig } from './economy/config'
import { activeSeason } from './seasons'
import { grantItems } from './items'
import { addDrop, rollEquipment } from './equipment'
import { neurosyncBonus } from './neurosync'
import { shipBattleBonuses } from './ship'
import { match3Injections,match3Rewards,type TowerMatch3Move,type BoardReward } from './tower-match3'
import type { SaveState } from './state'

export const towerUnlocked = (state: SaveState, config = economyConfig) => state.maxReachedChapter > config.tower.unlockChapter
export const towerSeed = (floor: number) => next((floor ^ 0x746f7765) >>> 0).nextState
export function towerEnemies(floor: number, config: EconomyConfig = economyConfig) {
  const global = 180 + 2 * floor
  const chapter = Math.floor((global - 1) / 20) + 1
  const stage = (global - 1) % 20 + 1
  // Tower milestones own the boss premium, independently of campaign stages.
  const enemies = enemyTeam(chapter, stage, {...config, campaign:{...config.campaign,stageBossScale:1,chapterBossScale:1}})
  for (const enemy of enemies) {
    delete enemy.bossId
    delete enemy.bossName
    delete enemy.ultimateHeroId
  }
  if (floor % 10 === 0) {
    const boss = enemies[0]!
    boss.bossName = 'Страж Разлома'
    boss.scale *= config.campaign.stageBossScale
    boss.stats.hp *= config.campaign.stageBossScale
    boss.stats.attack *= config.campaign.stageBossScale
    boss.stats.defense *= config.campaign.stageBossScale
  }
  return enemies
}
export function towerReward(floor: number, chapter: number, config: EconomyConfig = economyConfig,day?:GameDay) {
  const multiplier=activeSeason(day,config).towerMultiplier
  return {...zeroAmounts(),
    essence:hourlyRate('essence',chapter,config)*config.tower.towerEssenceHours*multiplier,
    credits:hourlyRate('credits',chapter,config)*config.tower.creditHours*multiplier,
    crystals:floor%10===0?config.tower.bossCrystals*multiplier:0}
}
export function prepareTowerBattle(state: SaveState, floor: number, day: GameDay, config: EconomyConfig = economyConfig) {
  if (!towerUnlocked(state,config) || !Number.isSafeInteger(floor) || floor!==state.towerFloor+1 ||
      !validSquad(state,state.squad,config)) return null
  if(!Number.isFinite(dayOrdinal(day)) || state.towerDay!==null&&dayOrdinal(day)<dayOrdinal(state.towerDay) ||
      !Number.isSafeInteger(180+2*floor) || !Number.isFinite(enemyGrowth(180+2*floor,config)))return null
  const wins=state.towerDay===day?state.towerWinsToday:0
  if(wins>=config.tower.dailyWins)return null
  const teamA=playerTeam(state,config,day)
  if(teamA.length!==5)return null
  const seed=towerSeed(floor),teamB=towerEnemies(floor,config)
  const neuroSync=1+neurosyncBonus(state,day,config),bonuses=shipBattleBonuses(state,config)
  const receipt={seed,teamA,teamB,neuroSync,...bonuses,skillRules:'rarity' as const}
  return {receipt,wins}
}
export function simulateTowerBattle(receipt: NonNullable<ReturnType<typeof prepareTowerBattle>>['receipt'], floor:number, moves?:readonly TowerMatch3Move[], config:EconomyConfig=economyConfig) {
  const energyInjections=moves===undefined?undefined:match3Injections(floor,moves,config)
  if(energyInjections===null)return null
  const replay={...receipt,...(energyInjections===undefined?{}:{energyInjections})}
  const result=replayCampaignBattle(replay,config)
  const lastMove=moves?.at(-1)
  if(lastMove&&lastMove.tMs>result.durationMs)return null
  if(lastMove&&lastMove.tMs===result.durationMs){
    // A move can end the fight on its own tick only if it changed that tick.
    const earlier=energyInjections?.filter(injection=>injection.tMs<lastMove.tMs)
    if(!earlier||earlier.length===energyInjections?.length||
      replayCampaignBattle({...receipt,energyInjections:earlier},config).durationMs<=lastMove.tMs)return null
  }
  return {receipt:replay,result}
}
export function applyTowerBattle(state: SaveState, floor: number, config: EconomyConfig, day: GameDay,moves?:readonly TowerMatch3Move[]) {
  const prepared=prepareTowerBattle(state,floor,day,config)
  if(!prepared)return null
  const battle=simulateTowerBattle(prepared.receipt,floor,moves,config)
  if(!battle)return null
  const {receipt,result}=battle
  const {wins}=prepared
  const won=result.winner==='A'
  const reward=won?towerReward(floor,state.maxReachedChapter,config,day):zeroAmounts()
  let boardReward:BoardReward|undefined
  if(moves!==undefined){
    const collected=match3Rewards(floor,moves,result.durationMs,state.maxReachedChapter,config)
    if(!collected)return null
    boardReward=won?{credits:collected.credits,heroXp:collected.heroXp,essence:collected.essence,equipXp:collected.equipXp}:{credits:0,heroXp:0,essence:0,equipXp:0}
    reward.credits+=boardReward.credits;reward.heroXp+=boardReward.heroXp;reward.essence+=boardReward.essence
    if(!Number.isSafeInteger(state.equipment.equipXp+boardReward.equipXp))return null
    state.equipment.equipXp+=boardReward.equipXp
  }
  if(Object.values(reward).some(n=>!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER))return null
  state.towerDay=day
  state.towerWinsToday=wins+Number(won)
  state.equipment.lastDrops=[]
  if(won) {
    state.towerFloor=floor
    if(floor%10===0&&!grantItems(state,[{itemId:'ticket',count:1}],config))return null
    if(floor%50===0){
      if(floor>=300)addDrop(state,rollEquipment(state.equipment,state.maxReachedChapter,'mythic',config),config)
      else if(!grantItems(state,[{itemId:'gear-box-legendary',count:1}],config))return null
    }
  }
  state.equipment.battleDrops=state.equipment.lastDrops.map(d=>({...d,item:{...d.item}}))
  state.lastBattle={...receipt,chapter:Math.floor((180+2*floor-1)/20)+1,stage:(180+2*floor-1)%20+1,winner:result.winner,durationMs:result.durationMs,firstClear:won,reward,freeSummons:0,...(boardReward===undefined?{}:{boardReward})}
  return reward
}
