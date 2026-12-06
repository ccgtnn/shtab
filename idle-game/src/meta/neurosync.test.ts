import { expect,it } from 'vitest'
import { DAY_MS,gameDayKeyFallback } from '../core'
import { applyCommand,createInitialState,neurosyncBonus,neurosyncQuality,playerTeam,teamPower,teamFaction,economyConfig,replayCampaignBattle,trainingAttempt,trainingZone,zeroAmounts,type SaveState,type Command } from './index'
const hour=3600000, day='1970-01-02', at=(h:number)=>DAY_MS+(h-5)*hour
function run(s:SaveState,cmd:Command,now=at(8)){
  const r=applyCommand(s,cmd,now)
  if(!r.ok)throw Error(r.error)
  return r.value
}
function finish(s:SaveState,h:number,id:string,q:number,passedAntiAfk=true){
  const now=at(h),date=gameDayKeyFallback(now)
  s=run(s,{type:'START_TRAINING',id,day:date,correctedNowMs:now,attempt:trainingAttempt(s,date,trainingZone(now))},now).state
  const t=s.training!
  for(const [index,game] of t.games.entries()){
    const r=run(s,{type:'TRAINING_ROUND',id,index,game,serverToday:date,round:{difficulty:10,q,passedAntiAfk,durationMs:1000,interrupted:false}},now)
    if(index===t.games.length-1)return r
    s=r.state
  }
  throw Error('No rounds')
}
it('raw mean q, zero for anti-AFK, not weighted reward quality',()=>{
  const round={game:'stroop',difficulty:10,durationMs:1000,q:.8,passedAntiAfk:true}
  expect(neurosyncQuality([round,{...round,q:1,passedAntiAfk:false}])).toBeCloseTo(.4)
  const s=createInitialState(42,0)
  expect(neurosyncBonus(s,day)).toBe(0)
  const a=finish(s,8,'a',.8)
  expect(neurosyncBonus(a.state,day)).toBeCloseTo(.12)
  expect(a.state.training?.neurosyncImproved).toBe(true)
  expect(a.reward.crystals).toBeCloseTo(75*.95)
  expect(s.neurosync.bestQ).toBe(0)
  const b=finish(a.state,14,'b',.4)
  expect(neurosyncBonus(b.state,day)).toBeCloseTo(.12)
  expect(b.state.training?.neurosyncImproved).toBe(false)
  const c=finish(b.state,23,'c',1)
  expect(c.reward).toEqual(zeroAmounts())
  expect(c.claims).toEqual([])
  expect(neurosyncBonus(c.state,day)).toBeCloseTo(.15)
  expect(c.state.training?.neurosyncImproved).toBe(true)
  const d=finish(c.state,23.5,'d',1,false)
  expect(neurosyncBonus(d.state,day)).toBeCloseTo(.15)
  expect(d.state.training?.neurosyncImproved).toBe(false)
})
it('04:00 EKB is the day boundary; old bonus expires even before a command and cannot revive',()=>{
  const old=finish(createInitialState(42,0),23,'a',.8).state
  const before=at(28)-1,after=at(28)
  expect(gameDayKeyFallback(before)).toBe(day)
  expect(gameDayKeyFallback(after)).toBe('1970-01-03')
  expect(neurosyncBonus(old,gameDayKeyFallback(before))).toBeCloseTo(.12)
  expect(neurosyncBonus(old,gameDayKeyFallback(after))).toBe(0)
  const reset=run(old,{type:'COLLECT_AFK'},after).state
  expect(reset.neurosync).toEqual({day:'1970-01-03',bestQ:0})
  const next=finish(reset,28,'b',.4).state
  expect(neurosyncBonus(next,'1970-01-03')).toBeCloseTo(.06)
  expect(neurosyncBonus(next,day)).toBe(0)
})
it('standalone practice and incomplete training do not grant the bonus',()=>{
  let s=createInitialState(42,0)
  s=run(s,{type:'RECORD_PRACTICE',day,game:'stroop',round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:false}}).state
  expect(neurosyncBonus(s,day)).toBe(0)
  s=run(s,{type:'START_TRAINING',id:'incomplete',day,correctedNowMs:at(8),attempt:1}).state
  s=run(s,{type:'TRAINING_ROUND',id:'incomplete',index:0,game:s.training!.games[0]!,round:{difficulty:10,q:1,passedAntiAfk:true,durationMs:1000,interrupted:false}}).state
  expect(neurosyncBonus(s,day)).toBe(0)
})
it('battle uses saved multiplier on every player stat, never on enemies; log and power are deterministic',()=>{
  const s=createInitialState(42,0)
  s.heroes.seira={level:20,stars:1,breakthroughs:[10],invested:{credits:0,heroXp:0,essence:0}}
  s.squad=['seira',null,null,null,null]
  const buffed={...s,neurosync:{day,bestQ:.8}}
  const cmd={type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng} as const
  const a=run(s,cmd).state.lastBattle!,b=run(buffed,cmd).state.lastBattle!
  expect(a.seed).toBe(b.seed)
  expect(a.neuroSync).toBe(1)
  expect(b.neuroSync).toBeCloseTo(1.12)
  const unbuffed=replayCampaignBattle(a),boosted=replayCampaignBattle(b)
  expect(boosted).not.toEqual(unbuffed)
  expect(boosted).toEqual(replayCampaignBattle(JSON.parse(JSON.stringify(b))))
  expect(boosted.winner).toBe(b.winner)
  expect(boosted.durationMs).toBe(b.durationMs)
  const hp=(r:typeof boosted,id:string)=>r.events.find(e=>e.tMs===0&&e.targetId===id)?.maxHp
  expect(hp(boosted,'A-0')).toBeCloseTo(hp(unbuffed,'A-0')!*1.12)
  expect(hp(boosted,'B-0')).toBe(hp(unbuffed,'B-0'))
  const team=playerTeam(s),raw=team.reduce((n,u)=>n+u.stats.hp/10+u.stats.attack*2+u.stats.defense*1.5,0)
  expect(teamPower(team,economyConfig,1.12)).toBe(Math.round(raw*(1+teamFaction(team))*1.12))
  expect(run(buffed,cmd).state.lastBattle).toEqual(b)
  expect(run(buffed,cmd,at(28)).state.lastBattle?.neuroSync).toBe(1)
})
