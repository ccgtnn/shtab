import { expect,it } from 'vitest'
import { applyCommand,availableGames,createInitialState,CURRENT_SCHEMA,dailyGames,legacyInitialBrain,migrations,neurosyncQuality,type Command,type SaveStateV27 } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { replay } from './replay'
const day='1970-01-02',now=86400000+3*3600000
it('migrates v27 losslessly, retaining the old roster and exact uncertain request until acknowledgement',()=>{
 const current=createInitialState(42,0)
 const training={id:'legacy-five',day,zone:'morning' as const,attempt:1,games:['stroop','memory','hiddenrule','nback','tower'],rounds:[],reward:null}
 const old:SaveStateV27={...current,schemaVersion:27,brain:{...legacyInitialBrain(),nback:{rank:3,difficulty:91,lastBand:'excellent',highStreak:1}},training}
 const before=JSON.stringify(old)
 expect(migrations[27]!(old)).toEqual({...old,schemaVersion:28,brain:{...old.brain,navigator:current.brain.navigator}})
 const attempt={key:'00000000-0000-4000-8000-000000000028',eventAt:'1970-01-02T03:00:00Z',count:1,payload:{expected_version:1,schema_version:27,state:old,claims:[],sessions:[]}}
 const bytes=JSON.stringify(attempt)
 const decoded=decodeCache({initial:old,snapshot:{version:1,schemaVersion:27,state:old,claims:[]},pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:now}],attempt})
 expect(decoded.initial).toEqual({...old,schemaVersion:CURRENT_SCHEMA,brain:{...old.brain,navigator:current.brain.navigator}})
 expect(decoded.initial.training).toEqual(training)
 expect(JSON.stringify(decoded.attempt)).toBe(bytes)
 expect(JSON.stringify(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt)).toBe(bytes)
 expect(JSON.stringify(old)).toBe(before)
 expect(decodeState(old,27).brain.navigator).toEqual(current.brain.navigator)
})
it('uses the confirmed five-game lineup for new queues and replays historical N-back rosters unchanged',()=>{
 const state=createInitialState(42,0)
 expect(availableGames).toContain('nback');expect(availableGames).toContain('navigator')
 expect(dailyGames(day)).toEqual(['stroop','memory','hiddenrule','navigator','tower'])
 const start:Command={type:'START_TRAINING',id:'training',day,correctedNowMs:now,attempt:1,games:dailyGames(day)}
 const record={initial:state,snapshot:{version:1,schemaVersion:CURRENT_SCHEMA,state,claims:[]},pendingCommands:[{command:start,nowMs:now}],attempt:null}
 expect(replay(record,null).state.training?.games).toEqual(dailyGames(day))
 const legacy=['stroop','memory','hiddenrule','nback','tower']
 const pending=JSON.parse(JSON.stringify({...record,pendingCommands:[{command:{...start,games:legacy},nowMs:now}]}))
 expect(replay(pending,null).state.training?.games).toEqual(legacy)
 const {games,...oldStart}=start;void games
 expect(new Set(replay({...record,pendingCommands:[{command:oldStart,nowMs:now}]},null).state.training?.games)).toEqual(new Set(['stroop','memory','nback']))
})
it('records Navigator through the existing practice staircase and training reward/Neurosync path',()=>{
 let state=createInitialState(42,0)
 state.brain.navigator={rank:1,difficulty:95,lastBand:'excellent',highStreak:2}
 const practice=applyCommand(state,{type:'RECORD_PRACTICE',game:'navigator',day,round:{rank:1,difficulty:95,q:1,passedAntiAfk:true,interrupted:false,durationMs:1000}},now)
 if(!practice.ok)throw Error(practice.error)
 expect(practice.value.state.brain.navigator).toEqual({rank:2,difficulty:40,lastBand:null,highStreak:0})
 expect(practice.value.sessions[0]?.game).toBe('navigator');expect(practice.value.reward.crystals).toBe(0)
 const begin=applyCommand(state,{type:'START_TRAINING',id:'new-five',day,correctedNowMs:now,attempt:1,games:dailyGames(day)},now)
 if(!begin.ok)throw Error(begin.error)
 state=begin.value.state
 for(const [index,game] of state.training!.games.entries()){
  const progress=state.brain[game]!,q=game==='navigator'?.5:1
  const result=applyCommand(state,{type:'TRAINING_ROUND',id:'new-five',index,game,serverToday:day,round:{rank:progress.rank,difficulty:progress.difficulty,q,passedAntiAfk:true,interrupted:false,durationMs:1000}},now)
  if(!result.ok)throw Error(result.error)
  expect(result.value.reward.crystals).toBeCloseTo(index===4?75*.975:0)
  state=result.value.state
 }
 expect(neurosyncQuality(state.training!.rounds)).toBeCloseTo(.9)
 expect(state.neurosync.bestQ).toBeCloseTo(.9)
})
