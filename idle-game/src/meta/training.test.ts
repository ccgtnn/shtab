import { initialEquipment } from './equipment'
import { expect,it } from 'vitest'
import { DAY_MS } from '../core'
import { applyCommand,createInitialState,initialCrew,initialSummon,initialCampaign,initialNeurosync,dailyGames,trainingZone,trainingAttempt,zeroAmounts,migrateEnvelope,economyConfig,type SaveState,type SaveStateV3,type Command } from './index'
const hour=3600000,day='1970-01-02',at=(h:number)=>DAY_MS+(h-5)*hour
const initial=()=>createInitialState(42,0)
function run(s:SaveState,cmd:Command,now=at(8)){
  const r=applyCommand(s,cmd,now)
  if(!r.ok)throw Error(r.error)
  return r.value
}
function start(s:SaveState,h:number,id:string){
  return run(s,{type:'START_TRAINING',id,day,correctedNowMs:at(h),attempt:trainingAttempt(s,day,trainingZone(at(h)))},at(h)).state
}
function round(s:SaveState,now=at(8),q=1,passedAntiAfk=true){
  const t=s.training!,game=t.games[t.rounds.length]!,p=s.brain[game]!
  return run(s,{type:'TRAINING_ROUND',id:t.id,index:t.rounds.length,game,serverToday:day,round:{rank:p.rank,difficulty:p.difficulty,q,passedAntiAfk,durationMs:1000,interrupted:false}},now)
}
function finish(s:SaveState,h:number,id:string,q=1){
  s=start(s,h,id)
  for(let n=0;n<4;n++)s=round(s,at(h),q).state
  return round(s,at(h),q)
}
it('all zone boundaries are exact in UTC+5',()=>{
  expect([3+59/60,4,11+59/60,12,17+59/60,18,21+59/60,22].map(h=>trainingZone(Math.round(at(h))))).toEqual(['free','morning','morning','day','day','evening','evening','free'])
})
it('first, second, third training in one zone pay 100%,30%,2% with distinct claims',()=>{
  const a=finish(initial(),8,'a'),b=finish(a.state,8,'b'),c=finish(b.state,8,'c')
  expect(a.reward).toEqual({credits:840,heroXp:560,essence:84,crystals:75})
  expect(b.reward.crystals).toBe(22.5)
  expect(c.reward.crystals).toBe(1.5)
  expect(a.claims).toEqual([{key:'training-morning:'+day,day}])
  expect(b.claims).toEqual([{key:'training-morning-2:'+day,day}])
  expect(c.claims).toEqual([])
  expect(c.state.pendingFractions.crystals).toBe(0)
  expect(c.state.balances.crystals).toBe(99)
})
it('three zones pay three full rewards; free zone pays none',()=>{
  const a=finish(initial(),8,'a'),b=finish(a.state,14,'b'),c=finish(b.state,20,'c'),d=finish(c.state,23,'d')
  expect(c.state.balances.credits).toBe(2520)
  expect(c.state.balances.crystals).toBe(225)
  expect([a,b,c].map(x=>x.claims[0]?.key)).toEqual(['training-morning:'+day,'training-day:'+day,'training-evening:'+day])
  expect(d.reward).toEqual(zeroAmounts())
  expect(d.claims).toEqual([])
})
it('daily lineup is deterministic, repeats a focus, and covers five games in two days',()=>{
  expect(dailyGames(day)).toEqual(['stroop','memory','hiddenrule','navigator','tower'])
  const legacy=['stroop','memory','nback'],a=dailyGames(day,legacy)
  expect(a).toEqual(dailyGames(day,legacy));expect(a).toHaveLength(4);expect(new Set(a).size).toBe(3)
  expect(a[0]).toBe('stroop');expect(a.at(-1)).toBe('nback')
  const games=['stroop','memory','logic','nback']
  expect(dailyGames(day,games)).toEqual(games)
  const five=[...games,'math'],next='1970-01-03'
  expect(new Set([...dailyGames(day,five),...dailyGames(next,five)])).toEqual(new Set(five))
})
it('resumes serialized progress and pays the start zone after crossing noon',()=>{
  const a=start(initial(),11,'a'),b=round(a,at(11))
  expect(b.sessions).toHaveLength(1);expect(b.reward).toEqual(zeroAmounts())
  let s=JSON.parse(JSON.stringify(b.state)) as SaveState
  const t=s.training!,game=t.games[1]!
  const interrupted=run(s,{type:'TRAINING_ROUND',id:t.id,index:1,game,round:{difficulty:10,q:0,passedAntiAfk:false,durationMs:1,interrupted:true}})
  expect(interrupted.state).toEqual(s);expect(interrupted.sessions).toEqual([])
  for(let n=1;n<4;n++)s=round(s,at(12)).state
  const end=round(s,at(12))
  expect(end.claims).toEqual([{key:'training-morning:'+day,day}])
  expect(end.state.training?.rounds).toHaveLength(5)
  expect(end.state.brain.stroop?.difficulty).toBeGreaterThan(10)
})
it('quality scales by honest rounds and q, rejected duplicates do not pay twice',()=>{
  let s=start(initial(),8,'a')
  s=round(s,at(8),.5,false).state
  s=round(s,at(8),.5).state;s=round(s,at(8),.5).state;s=round(s,at(8),.5).state
  expect(round(s,at(8),.5).reward.crystals).toBeCloseTo(75*.8*.875)
  const t=s.training!,game=t.games[4]!
  const end=run(s,{type:'TRAINING_ROUND',id:t.id,index:4,game,serverToday:day,claimed:[{key:'training-morning:'+day}],round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1,interrupted:false}})
  expect(end.reward).toEqual(zeroAmounts());expect(end.sessions).toHaveLength(1)
})
it('migrates real v3 state, preserving historical balances and counts',()=>{
  const {training,zoneCounts,heroes,squad,shards,lastHeroResetDay,summonPity,wishlist,starterSummonUsed,summonRng,lastSummon,campaign,campaignRng,freeSummons,lastBattle,neurosync,chest,...rest}=initial();void training;void zoneCounts;void heroes;void squad;void shards;void lastHeroResetDay;void summonPity;void wishlist;void starterSummonUsed;void summonRng;void lastSummon;void campaign;void campaignRng;void freeSummons;void lastBattle;void neurosync;void chest
  const old:SaveStateV3={...rest,schemaVersion:3,trainingCounts:{[day]:2},balances:{credits:12,heroXp:3,essence:4,crystals:5}}
  expect(migrateEnvelope({schemaVersion:3,savedAtMs:0,data:old},24)).toEqual({ok:true,value:{schemaVersion:24,savedAtMs:0,data:{...old,schemaVersion:24,safe:createInitialState(old.sessionSeed,0).safe,factionChest:createInitialState(old.sessionSeed,0).factionChest,towerConsolationsToday:0,bonusBoards:{},training:null,zoneCounts:{},...initialCrew(),...initialSummon(old.sessionSeed),...initialCampaign(old.sessionSeed),neurosync:initialNeurosync(),chest:{points:0,log:{},history:[]},equipment:initialEquipment(old.sessionSeed),lastDailyLogin:null,resonanceLevel:null,towerFloor:0,towerWinsToday:0,towerDay:null}}})
})

it('five rounds pay exactly once on the last round; legacy four-round plans finish unchanged',()=>{
  for(const games of [dailyGames(day),['stroop','memory','hiddenrule','nback'],['stroop','memory','hiddenrule','nback','tower']]){
    let s=run(initial(),{type:'START_TRAINING',id:'legacy-or-new',day,correctedNowMs:at(8),attempt:1,games}).state
    for(let i=0;i<games.length;i++){
      const result=round(s)
      expect(result.claims).toHaveLength(i===games.length-1?1:0)
      expect(result.reward.crystals).toBe(i===games.length-1?75:0)
      s=result.state
    }
    expect(s.balances.crystals).toBe(75)
    const duplicate=applyCommand(s,{type:'TRAINING_ROUND',id:'legacy-or-new',index:games.length-1,game:games.at(-1)!,serverToday:day,round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1,interrupted:false}},at(8))
    expect(duplicate.ok).toBe(false)
  }
})

it('locks the rewarded evening slot at 21:59 even if finished at 22:10',()=>{
 let state=start(initial(),21+59/60,'late')
 expect(state.training?.zone).toBe('evening')
 for(let i=0;i<4;i++)state=round(state,at(22+10/60)).state
 const result=round(state,at(22+10/60))
 expect(result.claims.map(c=>c.key)).toEqual(['training-evening:'+day])
 expect(result.reward.crystals).toBe(economyConfig.training.crystals)
 const free=finish(initial(),22,'free-evening')
 expect(free.claims).toEqual([]);expect(free.reward.crystals).toBe(0)
})
