import { normalizeBattleSpeed } from '../../idle-game/src/meta/battle-tempo'
import { enemyTeam } from '../../idle-game/src/meta/campaign'
import { towerEnemies } from '../../idle-game/src/meta/tower'
import { expect,it } from 'vitest'
import { dayOrdinal,dayFromOrdinal,DAY_MS,next } from '../../idle-game/src/core'
import { activeSeason,isoWeek,seasonGameDay,adventAvailability,applyCommand,createInitialState,economyConfig,
 playerTeam,heroDefinition,neurosyncBonus,trainingPreview,drawSummon,campaignEquipment,towerReward,
 baseAfkRate,settleAfk,afkStatus,migrateEnvelope,type SeasonId,type SaveState } from '../../idle-game/src/meta/index'
const HOUR=3600000
const nowFor=(day:string)=>dayOrdinal(day)*DAY_MS+12*HOUR
function dayFor(id:SeasonId){
 const start=dayOrdinal('2027-02-01')
 for(let n=0;n<60;n++){
  const day=dayFromOrdinal(start+n)
  if(activeSeason(day).id===id)return day
 }
 throw Error('No season')
}
function command(state:SaveState,cmd:Parameters<typeof applyCommand>[1],day:string,now=nowFor(day)){
 const result=applyCommand(state,cmd,now,economyConfig,day)
 if(!result.ok)throw Error(result.error)
 return result.value
}
function crew(day:string){
 const state=createInitialState(42,nowFor(day))
 for(const id of ['seira','gretta','lyra','mia','selena'])state.heroes[id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad=['seira','gretta','lyra','mia','selena'];state.maxReachedChapter=11
 return state
}
it('selects annual winter boundaries and ISO weeks, switching at Monday 04:00 with configured offset',()=>{
 expect(activeSeason('2026-12-17').id).not.toBe('new-year')
 expect(activeSeason('2026-12-18').eventYear).toBe(2026)
 expect(activeSeason('2027-01-14').eventYear).toBe(2026)
 expect(activeSeason('2027-01-15').id).not.toBe('new-year')
 expect(activeSeason('2027-12-18').eventYear).toBe(2027)
 expect(isoWeek('2027-01-01')).toBe(53)
 const boundary=dayOrdinal('2027-01-24')*DAY_MS+23*HOUR
 expect(activeSeason(seasonGameDay(boundary-1)).id).toBe('nebula')
 expect(activeSeason(seasonGameDay(boundary)).id).toBe('treasure')
 const config={...economyConfig,training:{...economyConfig.training,utcOffsetHours:-3}}
 const shifted=dayOrdinal('2027-01-25')*DAY_MS+7*HOUR
 expect(seasonGameDay(shifted-1,config)).toBe('2027-01-24')
 expect(seasonGameDay(shifted,config)).toBe('2027-01-25')
})
it('applies faction stats only to the weekly faction and stores deterministic battle snapshots',()=>{
 const day=dayFor('forge'),state=crew(day)
 const plain=playerTeam(state),boosted=playerTeam(state,economyConfig,day)
 boosted.forEach((unit,index)=>{
  const multiplier=heroDefinition(unit.heroId)?.faction==='forge'?1.15:1
  for(const key of ['hp','attack','defense','attackSpeed'] as const)expect(unit.stats[key]).toBeCloseTo(plain[index]!.stats[key]*multiplier)
 })
 expect(playerTeam(state,economyConfig,dayFor('rift'))).toEqual(plain)
 const battle={type:'battle-resolve' as const,chapter:1,stage:1,seed:state.campaignRng}
 const first=command(state,battle,day).state
 expect(first.lastBattle?.teamA).toEqual(normalizeBattleSpeed(boosted,enemyTeam(1,1)).teamA)
 expect(command(state,battle,day).state.lastBattle).toEqual(first.lastBattle)
 const tower=command(state,{type:'tower-battle',floor:1},day).state
 expect(tower.lastBattle?.teamA).toEqual(normalizeBattleSpeed(boosted,towerEnemies(1)).teamA)
})
it('doubles faction SSR weights inside the existing selected pool with one deterministic selection draw',()=>{
 const day=dayFor('forge'),off=dayFor('mind')
 const catalog=economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR')
 const forge=catalog.find(h=>h.faction==='forge')!,other=catalog.find(h=>h.faction!=='forge')!
 const config={...economyConfig,heroes:{...economyConfig.heroes,catalog:[forge,other]}}
 for(let seed=1;seed<=100;seed++){
  const cursor={rng:seed,pity:config.summon.pityLimit-1},roll=next(seed).value
  expect(drawSummon(cursor,[],config,day).hero.id).toBe(roll<2/3?forge.id:other.id)
  expect(drawSummon(cursor,[],config,off).hero.id).toBe(roll<.5?forge.id:other.id)
 }
})
it('treasure doubles normal-stage drop chance and credited AFK drop progress, leaving other weeks ordinary',()=>{
 const treasure=dayFor('treasure'),off=dayFor('rift')
 let seed=1
 while(next(seed).value<.2||next(seed).value>=.4)seed++
 const state=createInitialState(42,0);state.equipment.rng=seed
 const normal=structuredClone(state),bonus=structuredClone(state)
 campaignEquipment(normal,1,1,economyConfig,off)
 campaignEquipment(bonus,1,1,economyConfig,treasure)
 expect(normal.equipment.lastDrops).toHaveLength(0)
 expect(bonus.equipment.lastDrops).toHaveLength(1)
 for(const [day,count] of [[treasure,1],[off,0]] as const){
  const now=nowFor(day),save=createInitialState(42,now-4*HOUR)
  const collected=command(save,{type:'COLLECT_AFK'},day,now).state
  expect(collected.equipment.lastDrops).toHaveLength(count)
 }
})
it('rift multiplies tower currencies and mind adds five percentage points to the cap and scales trainer rewards',()=>{
 const rift=dayFor('rift'),mind=dayFor('mind'),off=dayFor('forge')
 const base=towerReward(10,20,economyConfig,off),boost=towerReward(10,20,economyConfig,rift)
 for(const key of ['credits','essence','crystals'] as const)expect(boost[key]).toBe(base[key]*1.5)
 const state=createInitialState(42,0)
 state.neurosync={day:mind,bestQ:1}
 expect(neurosyncBonus(state,mind)).toBeCloseTo(.2)
 state.neurosync.day=off
 expect(neurosyncBonus(state,off)).toBeCloseTo(.15)
 const ordinary=trainingPreview(state,'morning',1,economyConfig,off)
 const reward=trainingPreview(state,'morning',1,economyConfig,mind)
 for(const key of ['credits','heroXp','essence','crystals'] as const)expect(reward[key]).toBe(ordinary[key]*1.5)
})
it('advent permits catch-up through January 14, rejects future/expired/repeated days and separates years',()=>{
 let state=createInitialState(42,nowFor('2026-12-17'))
 expect(adventAvailability(state,1,'2026-12-17')).toBe('expired')
 expect(adventAvailability(state,2,'2026-12-18')).toBe('future')
 expect(applyCommand(state,{type:'claim-advent',day:2},nowFor('2026-12-18'),undefined,'2026-12-18').ok).toBe(false)
 state=command(state,{type:'claim-advent',day:1},'2026-12-20').state
 expect(adventAvailability(state,1,'2027-01-14')).toBe('claimed')
 expect(state.inventoryGifts['gift-1']?.resources.crystals).toBe(200)
 expect(state.inventoryGifts['gift-1']?.items).toEqual({'capsule-8':1})
 expect(adventAvailability(state,14,'2027-01-14')).toBe('available')
 expect(adventAvailability(state,14,'2027-01-15')).toBe('expired')
 expect(adventAvailability(state,1,'2027-12-18')).toBe('available')
})
it('all fourteen configured gifts match the promised calendar and grant fixed cargo gifts only once',()=>{
 const crystals=[200,0,300,0,0,0,500,0,600,0,0,800,0,1000]
 const items=[{'capsule-8':1},{ticket:1},{},{'gear-box-epic':1},{'capsule-24':1},{ticket:2},{'gear-box-epic':1},{'capsule-24':1,ticket:1},{},{'gear-box-legendary':1},{ticket:3},{'capsule-24':1},{ticket:5},{'ssr-token':1}]
 let state=createInitialState(42,nowFor('2027-01-01'))
 for(let day=1;day<=14;day++){
  state=command(state,{type:'claim-advent',day},'2027-01-01').state
  const gift=state.inventoryGifts['gift-'+day]!
  expect(gift.resources.crystals).toBe(crystals[day-1])
  expect(gift.items).toEqual(items[day-1])
  expect(applyCommand(state,{type:'claim-advent',day},nowFor('2027-01-01'),undefined,'2027-01-01').ok).toBe(false)
 }
 expect(state.adventClaimed['2026']).toHaveLength(14)
 expect(state.balances.crystals).toBe(0)
})
it('holiday income is doubled only for credited holiday hours, with real storage capacity and ordinary login outside holidays',()=>{
 const now=dayOrdinal('2027-01-01')*DAY_MS,state=createInitialState(42,now-2*HOUR)
 const base=baseAfkRate(state,economyConfig)/24
 settleAfk(state,now,economyConfig,'2027-01-01')
 expect(state.afkBank).toBeCloseTo(base*3)
 expect(state.afkStoredHours).toBe(2)
 expect(state.equipment.afkHours).toBe(2)
 expect(afkStatus(state,economyConfig).afk_full_at_ms-now).toBe(10*HOUR)
 expect(command(createInitialState(42,nowFor('2027-01-01')),{type:'daily-login'},'2027-01-01').reward.crystals).toBe(200)
 expect(command(createInitialState(42,nowFor('2027-01-15')),{type:'daily-login'},'2027-01-15').reward.crystals).toBe(50)
 expect(towerReward(10,20,economyConfig,'2027-01-01').crystals).toBe(450)
 expect(towerReward(10,20,economyConfig,'2026-12-20').crystals).toBe(300)
})
it('winter doubles ideal-sleep chest points for the activity day, without doubling other chest points',()=>{
 const day='2026-12-20',feed={day,sleep_logged:true,bed_before_target:true,wake_before_target:true,workout_done:true,workout_is_pr:false,main_task_done:true,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
 const result=command(createInitialState(42,nowFor(day)),{type:'CLAIM_SHTAB_DAY',day,feedDay:feed,claimed:[],serverToday:day},day)
 expect(result.state.chest.points).toBe(4+2+1)
 const off='2027-01-15'
 expect(command(createInitialState(42,nowFor(off)),{type:'CLAIM_SHTAB_DAY',day:off,feedDay:{...feed,day:off},claimed:[],serverToday:off},off).state.chest.points).toBe(2+2+1)
})
it('migrates old AFK bank at its original rate, preserves cargo and starts empty advent history',()=>{
 const save=createInitialState(42,0)
 const {adventClaimed,afkStoredHours,...legacy}=save
 void adventClaimed;void afkStoredHours
 const bank=baseAfkRate(save,economyConfig)/24*2
 const result=migrateEnvelope({schemaVersion:17,savedAtMs:0,data:{...legacy,schemaVersion:17,afkBank:bank}})
 if(!result.ok)throw Error(result.error)
 expect(result.value.data).toEqual({...save,cabins:{version:1,data:{}},afkBank:bank,afkStoredHours:2})
})
