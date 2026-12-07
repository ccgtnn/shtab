import { DAY_MS,gameDayKeyFallback } from '../src/core'
import type { Squad,CampaignUnit } from '../src/core'
import { applyCommand,createInitialState,economyConfig,heroDefinition,heroStats,heroLevelCost,heroBreakthroughCost,heroLevelCap,needsHeroBreakthrough,positionFor,teamPower,globalStage,enemyCount,upgradeCost,compartmentIds,trainingAttempt,trainingZone,type EconomyConfig,type SaveState,type Command,type FeedDay } from '../src/meta'

// Monday-start synthetic calendar. No real user data, no dev grants.
export const PLAYER={days:730,quality:.7,workoutDays:[0,2,4],idealDays:[0,1,2,3,4],taskDays:[0,1,2,3,4,5],morningHour:8,eveningHour:20,maxAttempts:3,checkpoints:[1,7,30,90,180,365,730],safetyStage:2400}
const HOUR=3600000,START=Date.UTC(2026,0,5)
const targets:Record<number,[number,number]>={7:[3,4],30:[9,11],90:[25,28],180:[40,44],365:[62,66],730:[85,90]}
const baseCampaign={enemyLevelLinear:.5,enemyLevelLog:0,enemyLevelLogScale:25,stageBossScale:1.3,chapterBossScale:1.6,endlessGrowth:1.03}
export const variants:Record<string,{linear:number;log:number;scale:number;endless:number;boss:number;chapterBoss:number;cost:number;hours:number;late?:number;lateStart?:number;relief?:number;normalize?:number;income?:number}> = {
  baseline:{linear:.5,log:0,scale:25,endless:1.03,boss:1.3,chapterBoss:1.6,cost:1.04,hours:1},
  a:{linear:0,log:18,scale:22,endless:1.00005,boss:1.10,chapterBoss:1.20,cost:1.10,hours:1},
  b:{linear:0,log:15,scale:22,endless:1.00008,boss:1.10,chapterBoss:1.20,cost:1.12,hours:1},
  c:{linear:0,log:12,scale:18,endless:1.00010,boss:1.05,chapterBoss:1.12,cost:1.14,hours:1},
  d:{linear:0,log:20,scale:35,endless:1.00003,boss:1.05,chapterBoss:1.12,cost:1.08,hours:1},
  e:{linear:0,log:10,scale:12,endless:1.00015,boss:1.05,chapterBoss:1.12,cost:1.15,hours:1},
  f:{linear:.025,log:8,scale:20,endless:1.00005,boss:1.05,chapterBoss:1.12,cost:1.10,hours:1},
  g:{linear:0,log:22,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1},
  h:{linear:0,log:24,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1},
  i:{linear:0,log:20,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  j:{linear:0,log:22,scale:7,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  k:{linear:0,log:22,scale:10,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  l:{linear:0,log:24,scale:10,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  m:{linear:0,log:18,scale:3,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.13,hours:1},
  n:{linear:0,log:22,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  o:{linear:0,log:18,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.13,hours:1},
  p:{linear:0,log:20,scale:5,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.15,hours:1},
  q:{linear:0,log:20,scale:3,endless:1.00005,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  r:{linear:0,log:25,scale:5,endless:1.00001,boss:1.02,chapterBoss:1.05,cost:1.08,hours:1},
  s:{linear:0,log:18,scale:3,endless:1.0002,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1},
  t:{linear:0,log:20,scale:5,endless:1.0002,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1},
  u1:{linear:0,log:22,scale:10,endless:1.0003,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  u2:{linear:0,log:22,scale:10,endless:1.0005,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  u3:{linear:0,log:22,scale:10,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  u4:{linear:0,log:22,scale:10,endless:1.001,boss:1.02,chapterBoss:1.05,cost:1.14,hours:1},
  v1:{linear:0,log:24,scale:10,endless:1.0003,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  v2:{linear:0,log:24,scale:10,endless:1.0005,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  v3:{linear:0,log:24,scale:10,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  v4:{linear:0,log:24,scale:10,endless:1.001,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  w1:{linear:0,log:22,scale:13,endless:1.0005,boss:1.02,chapterBoss:1.05,cost:1.15,hours:1},
  w2:{linear:0,log:22,scale:13,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.15,hours:1},
  w3:{linear:0,log:24,scale:15,endless:1.0005,boss:1.02,chapterBoss:1.05,cost:1.15,hours:1},
  w4:{linear:0,log:24,scale:15,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.15,hours:1},
  x1:{linear:0,log:22,scale:12,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  x2:{linear:0,log:22,scale:12,endless:1.001,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  x3:{linear:0,log:24,scale:15,endless:1.0007,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  x4:{linear:0,log:24,scale:15,endless:1.001,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y1:{linear:0,log:24,scale:10,endless:1.0005,late:1.00015,lateStart:900,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y2:{linear:0,log:24,scale:10,endless:1.0005,late:1.00005,lateStart:900,relief:0.35,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y3:{linear:0,log:24,scale:10,endless:1.0005,late:1.00025,lateStart:800,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y4:{linear:0,log:24,scale:10,endless:1.0005,late:1.0002,lateStart:1000,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y5:{linear:0,log:24,scale:10,endless:1.0005,late:1.0001,lateStart:800,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.12,hours:1},
  y6:{linear:0,log:24,scale:10,endless:1.00055,late:1.00015,lateStart:900,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.105,hours:1.25},
  z1:{linear:0,log:25,scale:12,endless:1.00055,late:1.00025,lateStart:900,relief:0.45,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.2},
  z2:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.09,hours:1.45},
  z3:{linear:0,log:24,scale:10,endless:1.0006,late:1.00035,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.09,hours:1.6},
  z4:{linear:0,log:24,scale:10,endless:1.0007,late:1.00025,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.09,hours:1.6},
  z5:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  z6:{linear:0,log:24,scale:10,endless:1.0005,late:1.00035,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  z7:{linear:0,log:24,scale:10,endless:1.0005,late:1.0002,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  z8:{linear:0,log:24,scale:10,endless:1.00065,late:1.00035,lateStart:900,relief:0.5,boss:1.02,chapterBoss:1.05,cost:1.085,hours:1.7},
  n1:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:.5,normalize:0.5,income:1,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  n2:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:.5,normalize:1,income:1,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  n3:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:.5,normalize:0.5,income:1,boss:1,chapterBoss:1.01,cost:1.1,hours:1.35},
  n4:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:.5,normalize:1,income:1,boss:1,chapterBoss:1.01,cost:1.1,hours:1.35},
  n5:{linear:0,log:24,scale:10,endless:1.00065,late:1.0002,lateStart:900,relief:.5,normalize:0,income:1,boss:1,chapterBoss:1.01,cost:1.1,hours:1.35},
  n6:{linear:0,log:24,scale:10,endless:1.00055,late:1.0003,lateStart:900,relief:.5,normalize:0,income:1,boss:1,chapterBoss:1.01,cost:1.095,hours:1.45},
  n7:{linear:0,log:24,scale:10,endless:1.00065,late:1.0003,lateStart:900,relief:.5,normalize:0.5,income:1,boss:1,chapterBoss:1.01,cost:1.095,hours:1.45},
  n8:{linear:0,log:24,scale:10,endless:1.00065,late:1.0003,lateStart:900,relief:.5,normalize:1,income:1,boss:1,chapterBoss:1.01,cost:1.095,hours:1.45},
  n9:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:.5,normalize:0.5,income:1.5,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  n10:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:.5,normalize:0,income:1.5,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  n11:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:.5,normalize:0,income:0.7,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  p1:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:0.65,normalize:1,boss:1,chapterBoss:1.01,cost:1.1,hours:1.35},
  p2:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:0.8,normalize:1,boss:1,chapterBoss:1.01,cost:1.1,hours:1.35},
  p3:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:0.65,normalize:1,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  p4:{linear:0,log:24,scale:10,endless:1.0006,late:1.00025,lateStart:900,relief:0.65,normalize:0,boss:1.02,chapterBoss:1.05,cost:1.1,hours:1.35},
  p5:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:0.7,normalize:1,boss:1,chapterBoss:1.01,cost:1.095,hours:1.45},
  p6:{linear:0,log:24,scale:10,endless:1.00065,late:1.00025,lateStart:900,relief:0.65,normalize:1,boss:1,chapterBoss:1.01,cost:1.09,hours:1.6},
}
function scenario(name:string):EconomyConfig{
  if(name==='current')return economyConfig
  const v=variants[name]
  if(!v)throw Error('Unknown variant '+name)
  return {...economyConfig,baseHourly:{credits:economyConfig.baseHourly.credits*(v.income??1),heroXp:economyConfig.baseHourly.heroXp*(v.income??1),essence:economyConfig.baseHourly.essence*(v.income??1)},heroes:{...economyConfig.heroes,costGrowth:v.cost,levelHours:v.hours},campaign:{...economyConfig.campaign,...baseCampaign,enemyLevelLinear:v.linear,enemyLevelLog:v.log,enemyLevelLogScale:v.scale,endlessGrowth:v.endless,endlessLateGrowth:v.late??v.endless,endlessLateStart:v.lateStart??900,enemyLevelEarlyRelief:v.relief??0,enemyPowerNormalization:v.normalize??0,stageBossScale:v.boss,chapterBossScale:v.chapterBoss}}
}
const raw=(u:CampaignUnit)=>u.stats.hp/10+u.stats.attack*2+u.stats.defense*1.5
function unit(id:string,level:number,stars:number,config:EconomyConfig):CampaignUnit{
  const def=heroDefinition(id,config)!
  return {id,heroId:id,position:positionFor(def),level,stars,scale:1,stats:heroStats(def,{level,stars,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}},config)}
}
type Candidate=CampaignUnit&{faction:string}
function byPower(a:CampaignUnit,b:CampaignUnit){return raw(b)-raw(a)||a.heroId.localeCompare(b.heroId)}
// Exact maximum of teamPower among legal row counts. For each faction and
// count in each row, the highest raw-power subset is optimal for that count.
// Enumerating these candidates covers the optimal squad's largest faction.
export function bestSquad(state:SaveState,config:EconomyConfig):Squad{
  const all:Candidate[]=Object.entries(state.heroes).map(([id,h])=>({...unit(id,h.level,h.stars,config),faction:heroDefinition(id,config)!.faction})).sort(byPower)
  const front=all.filter(u=>u.position==='front'),back=all.filter(u=>u.position==='back')
  const nf=Math.min(2,front.length),nb=Math.min(3,back.length)
  let best:Candidate[]=[...front.slice(0,nf),...back.slice(0,nb)],power=teamPower(best,config)
  for(const faction of new Set(all.map(u=>u.faction))){
    const a=front.filter(u=>u.faction===faction),b=front.filter(u=>u.faction!==faction)
    const c=back.filter(u=>u.faction===faction),d=back.filter(u=>u.faction!==faction)
    for(let i=0;i<=nf;i++)for(let j=0;j<=nb;j++){
      if(a.length<i||b.length<nf-i||c.length<j||d.length<nb-j)continue
      const list=[...a.slice(0,i),...b.slice(0,nf-i),...c.slice(0,j),...d.slice(0,nb-j)]
      const score=teamPower(list,config)
      if(score>power){power=score;best=list}
    }
  }
  const f=best.filter(u=>u.position==='front').sort(byPower).map(u=>u.heroId)
  const b=best.filter(u=>u.position==='back').sort(byPower).map(u=>u.heroId)
  return [f[0]??null,f[1]??null,b[0]??null,b[1]??null,b[2]??null]
}
interface Row {day:number;chapter:number;stage:number;level:number;stars:number;crystals:number;summons:number;ssr:number;chests:number;attempts:number;maxWall:number}
interface Wall {chapter:number;stage:number;from:number;to:number;days:number;open:boolean}
export function runProgression(variant='current',seed=42,days=PLAYER.days){
  const config=scenario(variant)
  const started=Date.now()
  let state=createInitialState(seed,START),now=START,day=gameDayKeyFallback(now),sleepStreak=0,summons=0,chests=0,crystals=0,battles=0,maxWall=0
  const checkpoints:Row[]=[],walls:Wall[]=[]
  let stalled:{chapter:number;stage:number;from:number}|null=null,firstChapterDay:number|null=null
  const step=(cmd:Command,required=true)=>{
    const result=applyCommand(state,cmd,now,config,day)
    if(!result.ok){if(required)throw Error(JSON.stringify({cmd,error:result.error,day}));return false}
    if(result.value.reward.crystals>0)crystals+=result.value.state.balances.crystals-state.balances.crystals
    state=result.value.state
    return true
  }
  // Fixed equal-level/one-star power ranking, not future knowledge of draws.
  const ssr=config.heroes.catalog.filter(h=>h.rarity==='SSR').map(h=>unit(h.id,1,1,config)).sort(byPower)
  step({type:'wishlist-set',ids:ssr.slice(0,config.summon.wishlistLimit).map(u=>u.heroId)})
  step({type:'summon-starter'});summons+=config.summon.batchSize
  function selectSquad(){
    const slots=bestSquad(state,config)
    if(slots.some((id,i)=>id!==state.squad[i]))step({type:'squad-set',slots})
  }
  function spend(){
    let changed=false
    while(state.freeSummons>0){step({type:'summon-free'});summons++;changed=true}
    while(state.balances.crystals>=config.summon.singleCost){step({type:'summon-1'});summons++;changed=true}
    while(state.chest.points>=config.chest.threshold){
      const eligible=ssr.find(u=>(state.heroes[u.heroId]?.stars??0)<config.heroes.rarityCap.SSR)
      if(!eligible)break
      step({type:'claim-chest',heroId:eligible.heroId});chests++;changed=true
    }
    if(changed||!state.squad.some(Boolean))selectSquad()
    // Round-robin lowest level first; breakthroughs at current cap. Exhaust
    // affordable upgrades on current team before spending on ship compartments.
    for(;;){
      const ids=state.squad.filter((id):id is string=>id!==null).sort((a,b)=>state.heroes[a]!.level-state.heroes[b]!.level||a.localeCompare(b))
      let upgraded=false
      for(const id of ids){
        const h=state.heroes[id]!,breakthrough=needsHeroBreakthrough(h,config)
        if(!breakthrough&&h.level>=heroLevelCap(h,config))continue
        const cost=breakthrough?heroBreakthroughCost(state,h,config):heroLevelCost(state,h,config)
        if(cost.credits>state.balances.credits||cost.heroXp>state.balances.heroXp||cost.essence>state.balances.essence)continue
        step({type:breakthrough?'hero-breakthrough':'hero-level-up',id});upgraded=true;break
      }
      if(!upgraded)break
    }
    // Cheap available upgrades, deterministic ties (compartment order).
    for(;;){
      const ids=compartmentIds.map(id=>({id,cost:upgradeCost(state,id,config)})).filter(x=>x.cost&&x.cost.credits<=state.balances.credits&&x.cost.essence<=state.balances.essence).sort((a,b)=>a.cost!.credits-b.cost!.credits)
      if(!ids.length)break
      step({type:'UPGRADE_COMPARTMENT',id:ids[0]!.id})
    }
    // Levels may alter the strongest faction lineup.
    if(changed)selectSquad()
  }
  function closeWall(n:number,open:boolean){
    if(!stalled)return
    const length=n-stalled.from+(open?1:0)
    maxWall=Math.max(maxWall,length)
    if(length>3)walls.push({...stalled,to:open?n:n-1,days:length,open})
    stalled=null
  }
  for(let n=1;n<=days;n++){
    const offset=START+(n-1)*DAY_MS
    now=offset+(PLAYER.morningHour-config.training.utcOffsetHours)*HOUR;day=gameDayKeyFallback(now)
    step({type:'COLLECT_AFK'})
    const weekday=(n-1)%7,ideal=PLAYER.idealDays.includes(weekday)
    sleepStreak=ideal?sleepStreak+1:0
    const feed:FeedDay={day,sleep_logged:ideal,bed_before_target:ideal,sleep_streak:sleepStreak,workout_done:PLAYER.workoutDays.includes(weekday),workout_is_pr:false,main_task_done:PLAYER.taskDays.includes(weekday),habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
    step({type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay:feed,claimed:[]})
    const id='sim-'+day
    step({type:'START_TRAINING',id,day,correctedNowMs:now,attempt:trainingAttempt(state,day,trainingZone(now,config))})
    for(let i=0;i<state.training!.games.length;i++){
      const game=state.training!.games[i]!,p=state.brain[game]!
      step({type:'TRAINING_ROUND',id,index:i,game,serverToday:day,round:{rank:p.rank,difficulty:p.difficulty,q:PLAYER.quality,passedAntiAfk:true,durationMs:1000,interrupted:false}})
    }
    selectSquad();spend()
    now=offset+(PLAYER.eveningHour-config.training.utcOffsetHours)*HOUR
    step({type:'COLLECT_AFK'});spend()
    while(globalStage(state.campaign.chapter,state.campaign.stage)<=PLAYER.safetyStage){
      const {chapter,stage}=state.campaign
      let won=false
      if(state.squad.filter(Boolean).length>=enemyCount(chapter,stage)){
        for(let attempt=0;attempt<PLAYER.maxAttempts;attempt++){
          // applyCommand -> applyCampaignAction -> replayCampaignBattle -> simulateBattle.
          step({type:'battle-resolve',chapter,stage,seed:state.campaignRng})
          battles++
          if(state.lastBattle?.firstClear){won=true;break}
        }
      }
      if(!won){if(!stalled)stalled={chapter,stage,from:n};break}
      closeWall(n,false);if(state.campaign.chapter>1&&firstChapterDay===null)firstChapterDay=n;spend()
    }
    if(PLAYER.checkpoints.includes(n)||n===days){
      const team=state.squad.filter((id):id is string=>id!==null).map(id=>state.heroes[id]!)
      const avg=(key:'level'|'stars')=>Number((team.reduce((sum,h)=>sum+h[key],0)/Math.max(1,team.length)).toFixed(2))
      checkpoints.push({day:n,...state.campaign,level:avg('level'),stars:avg('stars'),crystals,summons,ssr:ssr.filter(u=>state.heroes[u.heroId]).length,chests,attempts:battles,maxWall:Math.max(maxWall,stalled?n-stalled.from+1:0)})
    }
  }
  closeWall(days,true)
  const score=checkpoints.reduce((sum,r)=>{const t=targets[r.day];if(!t)return sum;const mid=(t[0]+t[1])/2;return sum+Math.abs(Math.log(r.chapter/mid))},0)
  return {variant,seed,firstChapterDay,finalTeam:state.squad.map(id=>id?{id,...state.heroes[id]}:null),finalShip:state.compartments,checkpoints,walls,maxWall,battles,score,elapsedMs:Date.now()-started,truncated:globalStage(state.campaign.chapter,state.campaign.stage)>PLAYER.safetyStage,config:{campaign:config.campaign,costGrowth:config.heroes.costGrowth,levelHours:config.heroes.levelHours,baseHourly:config.baseHourly}}
}
