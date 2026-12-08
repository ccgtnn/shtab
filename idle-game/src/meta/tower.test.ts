import { expect,it } from 'vitest'
import { applyCommand,match3BoardEffects,replayCampaignBattle,economyConfig,towerEnemies,towerSeed,towerReward,towerUnlocked,type SaveState } from './index'
import { migrateEnvelope } from './migrations'
import { towerTestState as strong,towerTestNow as now,towerTestMoves } from '../../tools/tower-test-fixture'
function fight(state:SaveState,time=now) {
  const result=applyCommand(state,{type:'tower-battle',floor:state.towerFloor+1},time)
  if(!result.ok)throw Error(result.error)
  return result.value
}
it('unlocks after completing chapter ten',()=>{
  const state=strong()
  state.maxReachedChapter=10
  expect(towerUnlocked(state)).toBe(false)
  expect(applyCommand(state,{type:'tower-battle',floor:1},now).ok).toBe(false)
  state.maxReachedChapter=11
  expect(towerUnlocked(state)).toBe(true)
})
it('generates identical floor enemies and seed, with only tower boss premiums',()=>{
  expect(towerEnemies(10)).toEqual(towerEnemies(10))
  expect(towerSeed(1)).toBe(towerSeed(1))
  expect(towerSeed(1)).not.toBe(towerSeed(2))
  const boss=towerEnemies(10)
  expect(boss[0]!.scale/boss[1]!.scale).toBeCloseTo(1.15)
  expect(towerEnemies(5).some(u=>u.bossName)).toBe(false)
})
it('limits victories to ten and resets at 04:00 Yekaterinburg',()=>{
  let state=strong()
  for(let n=0;n<10;n++)state=fight(state).state
  expect(state.towerWinsToday).toBe(10)
  expect(applyCommand(state,{type:'tower-battle',floor:11},now).ok).toBe(false)
  const reset=1796684400000
  expect(applyCommand(state,{type:'tower-battle',floor:11},reset-1).ok).toBe(false)
  expect(fight(state,reset).state.towerWinsToday).toBe(1)
})
it('grants first-clear rewards at 1, 10, 50 and mythic at 300; rejects stale floors',()=>{
  for(const floor of [1,10,50,300]){
    const state=strong();state.towerFloor=floor-1
    // Keep the real generator and battle engine, overpower the test enemies.
    const config={...economyConfig,campaign:{...economyConfig.campaign,enemyLevelLinear:0,enemyLevelLog:0,enemyLevelLateLinear:0,enemyLevelLateLog:0,endlessGrowth:1,endlessLateGrowth:1}}
    const result=applyCommand(state,{type:'tower-battle',floor},now,config)
    if(!result.ok)throw Error(result.error)
    expect(result.value.state.towerFloor).toBe(floor)
    expect(result.value.reward).toEqual(towerReward(floor,11,config))
    expect(applyCommand(result.value.state,{type:'tower-battle',floor},now,config).ok).toBe(false)
    if(floor===50)expect(result.value.state.inventory['gear-box-legendary']).toBe(1)
    if(floor===300)expect(result.value.state.equipment.lastDrops[0]!.item.rarity).toBe('mythic')
    if(floor%10===0)expect(result.value.state.inventory.ticket).toBe(1)
  }
})
it('losses are free and unlimited with a fixed replay',()=>{
  const state=strong()
  for(const hero of Object.values(state.heroes)){hero.level=1;hero.stars=1}
  const first=fight(state),second=fight(first.state)
  expect(first.state.towerFloor).toBe(0)
  expect(second.state.towerWinsToday).toBe(0)
  expect(second.state.lastBattle).toEqual(first.state.lastBattle)
  expect(second.state.balances).toEqual(state.balances)
})
it('migrates v15 without losing resonance or chest history',()=>{
  const old={...strong(),schemaVersion:15}
  const result=migrateEnvelope({schemaVersion:15,savedAtMs:now,data:old},24)
  if(!result.ok)throw Error(result.error)
  const state=result.value.data as SaveState
  expect([state.schemaVersion,state.towerFloor,state.towerWinsToday,state.towerDay]).toEqual([24,0,0,null])
  expect(state.balances).toEqual(old.balances)
})

it('applies board effects, keeps only floor rewards and replays the receipt',()=>{
  const state=strong(35),previous=structuredClone(state)
  const base=fight(state)
  const moves=towerTestMoves(),originalMoves=structuredClone(moves)
  const result=applyCommand(state,{type:'tower-battle',floor:1,moves},now)
  if(!result.ok)throw Error(result.error)
  const {state:next,reward}=result.value,receipt=next.lastBattle!
  expect(receipt.winner).toBe('A')
  expect(receipt.boardEffects).toEqual(match3BoardEffects(1,moves))
  expect(receipt).not.toHaveProperty('boardReward')
  expect(receipt.boardMoves).toBe(moves.length)
  expect(reward).toEqual(base.reward)
  expect(next.equipment.equipXp).toBe(state.equipment.equipXp)
  expect(replayCampaignBattle(receipt)).toMatchObject({winner:receipt.winner,durationMs:receipt.durationMs})
  expect(applyCommand(next,{type:'tower-battle',floor:1,moves},now).ok).toBe(false)
  expect(state).toEqual(previous)
  expect(moves).toEqual(originalMoves)
})

it('grants consolation for ten legal moves, only on the first five qualified defeats each day',()=>{
  let state=strong(15,1)
  const day='2026-12-16',tomorrow='2026-12-17'
  function lose(length:number|undefined,date=day){
    const result=applyCommand(state,{type:'tower-battle',floor:1,...(length===undefined?{}:{moves:towerTestMoves(1,length)})},now,undefined,date)
    if(!result.ok)throw Error(result.error)
    state=result.value.state
    expect(state.lastBattle?.winner).not.toBe('A')
    expect(state.towerWinsToday).toBe(0)
    return result.value.reward.crystals
  }
  expect(lose(undefined)).toBe(0)
  expect(lose(9)).toBe(0)
  expect(state.towerConsolationsToday).toBe(0)
  for(let i=1;i<=5;i++){
    expect(lose(10)).toBe(10)
    expect(state.towerConsolationsToday).toBe(i)
  }
  expect(lose(10)).toBe(0)
  expect(state.balances.crystals).toBe(50)
  expect(lose(10,tomorrow)).toBe(10)
  expect(state.towerConsolationsToday).toBe(1)
})

it('rejects impossible swaps, off-tick and repeated times, moves after battle, and an eleventh win',()=>{
  const state=strong(),[first,second]=towerTestMoves()
  const duration=fight(state).state.lastBattle!.durationMs
  for(const moves of [
    [{...first!,to:first!.from}],
    [{...first!,tMs:first!.tMs+1}],
    [first!,{...second!,tMs:first!.tMs}],
    [{...first!,tMs:duration+economyConfig.battle.tickMs}],
    towerTestMoves(1,201),
  ])expect(applyCommand(state,{type:'tower-battle',floor:1,moves},now).ok).toBe(false)
  let capped=state
  for(let i=0;i<10;i++)capped=fight(capped).state
  expect(applyCommand(capped,{type:'tower-battle',floor:11,moves:towerTestMoves(11,1)},now).ok).toBe(false)
})
it('keeps quick battle receipts and rewards equivalent to an empty board',()=>{
  const state=strong(),quick=fight(state)
  const board=applyCommand(state,{type:'tower-battle',floor:1,moves:[]},now)
  if(!board.ok)throw Error(board.error)
  expect(quick.state.lastBattle).not.toHaveProperty('energyInjections')
  expect(quick.state.lastBattle).not.toHaveProperty('boardReward')
  expect(board.value.state.lastBattle).toEqual({...quick.state.lastBattle,boardEffects:[],boardMoves:0})
  expect(quick.reward).toEqual(board.value.reward)
})
