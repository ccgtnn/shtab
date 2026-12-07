import { expect,it } from 'vitest'
import { applyCommand,createInitialState,economyConfig,towerEnemies,towerSeed,towerReward,towerUnlocked,type SaveState } from './index'
import { migrateEnvelope } from './migrations'
const now=1796601600000
function strong() {
  let state=createInitialState(42,now)
  for(const id of ['seira','gretta','lyra','mia','selena']){
    const result=applyCommand(state,{type:'dev-grant-hero',id},now,undefined,undefined,true)
    if(!result.ok)throw Error(result.error)
    state=result.value.state
    state.heroes[id]!.level=100;state.heroes[id]!.stars=5
  }
  state.squad=['seira','gretta','lyra','mia','selena']
  state.maxReachedChapter=11
  return state
}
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
  const result=migrateEnvelope({schemaVersion:15,savedAtMs:now,data:old})
  if(!result.ok)throw Error(result.error)
  const state=result.value.data as SaveState
  expect([state.schemaVersion,state.towerFloor,state.towerWinsToday,state.towerDay]).toEqual([18,0,0,null])
  expect(state.balances).toEqual(old.balances)
})
