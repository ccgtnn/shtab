import { expect,it } from 'vitest'
import { createInitialState,type SaveStateV1 } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { FutureSchema } from '../infra'
const current=createInitialState(42,0)
const {brain,...old}=current
void brain
const v1:SaveStateV1={...old,schemaVersion:1}
it('decodes live v1 server shape and rejects future schemas',()=>{
  expect(decodeState(v1,1)).toEqual(current)
  expect(()=>decodeState({...current,schemaVersion:3},3)).toThrow(FutureSchema)
})
it('migrates cached state but preserves exact uncertain v1 request',()=>{
  const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:1,state:v1,claims:[],sessions:[]}}
  const raw={snapshot:{version:1,schemaVersion:1,state:v1,claims:[]},initial:v1,pendingCommands:[{command:{type:'COLLECT_AFK'},nowMs:0}],attempt}
  const decoded=decodeCache(raw)
  expect(decoded.initial).toEqual(current)
  expect(decoded.snapshot.state).toEqual(current)
  expect(decoded.snapshot.schemaVersion).toBe(2)
  expect(decoded.attempt).toEqual(attempt)
  expect(decodeCache(JSON.parse(JSON.stringify(decoded))).attempt).toEqual(attempt)
})
