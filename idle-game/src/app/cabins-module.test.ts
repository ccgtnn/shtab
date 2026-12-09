import { reactive } from 'vue'
import { afterEach,expect,it,vi } from 'vitest'
import { createInitialState,CURRENT_SCHEMA,applyCommand,type CabinsLogic } from '../meta'
import { decodeCache,decodeState } from './save-codec'
import { replay } from './replay'
import { FutureSchema,type GameFeed } from '../infra'
const testModule=vi.hoisted(()=>({version:1,spend:4,grant:2,refuse:false}))
vi.mock('../../../idle-game-cabins/src/logic',async importOriginal=>{
 const original=await importOriginal<CabinsLogic>()
 const module:typeof original.cabinsModule={
  get version(){return testModule.version},initialData:()=>({}),
  validate:(data:unknown,version:number)=>version<=testModule.version&&!!data&&typeof data==='object',
  migrations:{1:()=>({visits:0})},validateAction:(action:unknown)=>action==='visit',
  apply:(data:Record<string,unknown>,_action:unknown,facts:{today:Record<string,unknown>|null})=>testModule.refuse?null:{data:{...data,visits:Number(data.visits??0)+1,fresh:facts.today?.main_task_done},spend:{credits:testModule.spend,heroXp:0,essence:0,crystals:0},grant:{credits:testModule.grant,heroXp:0,essence:0,crystals:0}},
 }
 return {...original,initialCabins:()=>({version:testModule.version,data:module.initialData()}),get CABINS_VERSION(){return testModule.version},upgradeCabins:(state:Parameters<typeof original.upgradeCabins>[0])=>original.upgradeCabins(state,module),applyCabins:(...args:Parameters<typeof original.applyCabins>)=>typeof args[1]==='object'?original.applyCabins(...args):original.applyCabins(args[0],args[1],args[2],module)}
})
afterEach(()=>{Object.assign(testModule,{version:1,spend:4,grant:2,refuse:false})})
const command={type:'cabins' as const,action:'visit'}
function record(){
 const state=createInitialState(42,0);state.balances.credits=10
 return {snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[{command,nowMs:0}],attempt:null}
}
it('adds the frozen v1 envelope losslessly to v24 and preserves the exact uncertain send',()=>{
 const {cabins,...rest}=createInitialState(42,0);void cabins
 const state={...rest,schemaVersion:24 as const}
 const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:24,state,claims:[],sessions:[]}}
 const out=decodeCache({...record(),snapshot:{version:1,schemaVersion:24,state,claims:[]},initial:state,attempt})
 expect(out.initial).toEqual({...state,schemaVersion:CURRENT_SCHEMA,rewardLog:[],cabins:{version:1,data:{}}})
 expect(out.attempt).toEqual(attempt)
})
it('upgrades acknowledged cabins only and blocks future acknowledged versions',()=>{
 const raw=record(),state=raw.initial
 const attempt={key:'00000000-0000-4000-8000-000000000001',eventAt:'1970-01-01T00:00:00.000Z',count:1,payload:{expected_version:1,schema_version:state.schemaVersion,state,claims:[],sessions:[]}}
 testModule.version=2
 const out=decodeCache({...raw,attempt})
 expect(out.initial.cabins).toEqual({version:2,data:{visits:0}})
 expect(out.attempt).toEqual(attempt)
 expect(()=>decodeState({...state,cabins:{version:3,data:{}}},26)).toThrow(FutureSchema)
 expect(()=>decodeCache({...raw,initial:{...state,cabins:{version:3,data:null}}})).toThrow(FutureSchema)
 const futureAttempt={...attempt,payload:{...attempt.payload,state:{...state,cabins:{version:99,data:{future:true}}}}}
 expect(decodeCache({...raw,attempt:futureAttempt}).attempt).toEqual(futureAttempt)
})
it('applies resources once with module data, rejects atomically and refreshes replay facts',()=>{
 const raw=record(),state=raw.initial,before=JSON.stringify(state)
 const result=applyCommand(reactive(state),command,0)
 expect(result.ok&&result.value.state.balances.credits).toBe(8)
 expect(result.ok&&result.value.state.cabins.data.visits).toBe(1)
 for(const spend of [11,-1,0.5,Infinity]){
  testModule.spend=spend
  expect(applyCommand(state,command,0).ok).toBe(false)
  expect(JSON.stringify(state)).toBe(before)
 }
 testModule.spend=4;testModule.refuse=true
 expect(applyCommand(state,command,0).ok).toBe(false)
 expect(JSON.stringify(state)).toBe(before)
 testModule.refuse=false
 const feed={today:{day:'2026-12-08',main_task_done:true},yesterday:{day:'2026-12-07'}} as GameFeed
 expect(replay(raw,feed).state.cabins.data.fresh).toBe(true)
 expect(replay(raw,{...feed,today:{...feed.today,main_task_done:false}}).state.cabins.data.fresh).toBe(false)
})


it('drops an expired cabin event without breaking later queued commands',async()=>{
 const original=await vi.importActual<CabinsLogic>('../../../idle-game-cabins/src/logic')
 const day='2026-12-09',event=original.dailyEvents(day,['vale'])[0]!
 const state=createInitialState(42,event.startMs);state.cabins={version:2,data:{heroes:{},completed:[],requestAnchor:null}}
 state.heroes.vale={level:1,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 const expired={type:'cabins' as const,action:{type:'dialogue',day,line:event.line,heroId:'vale',answer:original.dialogueFor(event,state.cabins).correct}}
 const raw:Parameters<typeof replay>[0]={snapshot:{version:1,schemaVersion:state.schemaVersion,state,claims:[]},initial:state,pendingCommands:[{command:expired,nowMs:event.startMs},{command:{type:'COLLECT_AFK'},nowMs:event.startMs+3600000}],attempt:null}
 const feed={server_now_ms:event.startMs+86400000,today:{day:'2026-12-10'},yesterday:{day}} as GameFeed
 const out=replay(raw,feed)
 expect(out.dropped).toBe(1);expect(out.kept).toHaveLength(1)
 expect(out.state.afkLastSettledAtMs).toBe(event.startMs+3600000)
 expect(out.state.cabins).toEqual(state.cabins)
})
