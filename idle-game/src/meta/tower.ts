import { normalizeBattleSpeed } from './battle-tempo'
import { dayOrdinal, next, type GameDay } from '../core'
import { enemyGrowth, enemyTeam, playerTeam, replayCampaignBattle, validSquad } from './campaign'
import { economyConfig, hourlyRate, zeroAmounts, type EconomyConfig } from './economy/config'
import { activeSeason } from './seasons'
import { grantItems } from './items'
import { addDrop, rollEquipment } from './equipment'
import { neurosyncBonus } from './neurosync'
import { shipBattleBonuses } from './ship'
import { match3BoardEffects,type TowerMatch3Move } from './tower-match3'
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
  const sameDay=state.towerDay===day
  const wins=sameDay?state.towerWinsToday:0
  const consolations=sameDay?state.towerConsolationsToday:0
  if(wins>=config.tower.dailyWins)return null
  const teamA=playerTeam(state,config,day)
  if(teamA.length!==5)return null
  const seed=towerSeed(floor),teams=normalizeBattleSpeed(teamA,towerEnemies(floor,config),config)
  const neuroSync=1+neurosyncBonus(state,day,config),bonuses=shipBattleBonuses(state,config)
  const receipt={seed,...teams,neuroSync,...bonuses,skillRules:'rarity' as const}
  return {receipt,wins,consolations}
}
export function simulateTowerBattle(receipt: NonNullable<ReturnType<typeof prepareTowerBattle>>['receipt'], floor:number, moves?:readonly TowerMatch3Move[], config:EconomyConfig=economyConfig) {
  const boardEffects=moves===undefined?undefined:match3BoardEffects(floor,moves,config)
  if(boardEffects===null)return null
  const replay={...receipt,...(boardEffects===undefined?{}:{boardEffects})}
  const result=replayCampaignBattle(replay,config)
  const lastMove=moves?.at(-1)
  if(lastMove&&lastMove.tMs>result.durationMs)return null
  if(lastMove&&lastMove.tMs===result.durationMs){
    // A move can end the fight on its own tick only if it changed that tick.
    const earlier=boardEffects?.filter(injection=>injection.tMs<lastMove.tMs)
    if(!earlier||earlier.length===boardEffects?.length||
      replayCampaignBattle({...receipt,boardEffects:earlier},config).durationMs<=lastMove.tMs)return null
  }
  return {receipt:replay,result}
}
export function applyTowerBattle(state: SaveState, floor: number, config: EconomyConfig, day: GameDay,moves?:readonly TowerMatch3Move[]) {
  const prepared=prepareTowerBattle(state,floor,day,config)
  if(!prepared)return null
  const battle=simulateTowerBattle(prepared.receipt,floor,moves,config)
  if(!battle)return null
  const {receipt,result}=battle
  const {wins,consolations}=prepared
  const won=result.winner==='A'
  const reward=won?towerReward(floor,state.maxReachedChapter,config,day):zeroAmounts()
  const consolation=config.tower.match3.consolation
  const granted=!won&&moves!==undefined&&moves.length>=consolation.minMoves&&consolations<consolation.dailyLimit
  if(granted)reward.crystals=consolation.crystals
  if(Object.values(reward).some(n=>!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER))return null
  state.towerDay=day
  state.towerWinsToday=wins+Number(won)
  state.towerConsolationsToday=consolations+Number(granted)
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
  state.lastBattle={...receipt,chapter:Math.floor((180+2*floor-1)/20)+1,stage:(180+2*floor-1)%20+1,winner:result.winner,durationMs:result.durationMs,firstClear:won,reward,freeSummons:0,...(moves===undefined?{}:{boardMoves:moves.length})}
  return reward
}
