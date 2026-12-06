import { expect,it } from 'vitest'
import { createInitialState,type SaveStateV1,type SaveStateV2,type SaveStateV3 } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { FutureSchema } from '../infra'
const current=createInitialState(42,0)
const {brain,training,zoneCounts,...old}=current
void training;void zoneCounts
const v1:SaveStateV1={...old,schemaVersion:1}
it('decodes live v1 server shape and rejects future schemas',()=>{
  expect(decodeState(v1,1)).toEqual(current)
  expect(()=>decodeState({...current,schemaVersion:5},5)).toThrow(FutureSchema)
})
it('migrates cached state but preserves exact uncertain v1 request',()=>{
  const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:1,state:v1,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:1,state:v1,claims:[]},initial:v1,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.initial).toEqual(current)
  expect(decoded.snapshot.state).toEqual(current)
  expect(decoded.snapshot.schemaVersion).toBe(4)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})

it('migrates v2 difficulty above 35 and preserves v2 in-flight payload',()=>{
  const v2:SaveStateV2={...old,schemaVersion:2,brain:{stroop:{difficulty:97,lastBand:'good'}}}
  const attempt={key:'00000000-0000-4000-8000-000000000002',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:2,state:v2,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:2,state:v2,claims:[]},initial:v2,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.snapshot.state?.brain.stroop).toEqual({rank:1,difficulty:97,lastBand:'good',highStreak:0})
  expect(decoded.snapshot.state?.brain.memory).toEqual(current.brain.memory)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})

it('migrates v3 and keeps its in-flight request identical',()=>{
  const v3:SaveStateV3={...old,schemaVersion:3,brain}
  const attempt={key:'00000000-0000-4000-8000-000000000003',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:3,state:v3,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:3,state:v3,claims:[]},initial:v3,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.snapshot.state).toEqual(current)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})
