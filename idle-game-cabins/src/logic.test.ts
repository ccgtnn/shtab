import { expect,it } from 'vitest'
import { applyCabins,upgradeCabins,cabinsModule,initialCabins,type CabinsModule,type CabinsFacts } from './logic'
const amounts=(credits=0)=>({credits,heroXp:0,essence:0,crystals:0})
const facts:CabinsFacts={serverDay:'2026-12-08',nowMs:100,ownedHeroes:['lyra'],today:{day:'2026-12-08',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true},yesterday:null,balances:amounts(10)}
const module:CabinsModule={
 version:2,initialData:()=>({count:0}),
 validate:(data,version)=>!!data&&typeof data==='object'&&'count' in data&&Number.isSafeInteger(data.count)&&(version===1||version===2),
 migrations:{1:data=>({...data,count:Number(data.count)+1})},
 validateAction:action=>action==='visit',
 apply:data=>({data:{count:Number(data.count)+1},spend:amounts(4),grant:amounts(2)}),
}
it('migrates on a copy through independently versioned steps and rejects future versions',()=>{
 const state={version:1,data:{count:3}}
 expect(upgradeCabins(state,module)).toEqual({version:2,data:{count:4}})
 expect(state).toEqual({version:1,data:{count:3}})
 expect(()=>upgradeCabins({version:3,data:{}},module)).toThrow('FUTURE_SCHEMA')
 expect(()=>upgradeCabins({version:1,data:{}},module)).toThrow('INVALID_CABINS')
})
it('returns data and resource changes together while preserving inputs',()=>{
 const state={version:2,data:{count:0}},before=JSON.stringify({state,facts})
 expect(applyCabins(state,'visit',facts,module)).toEqual({state:{version:2,data:{count:1}},balances:amounts(8),grant:amounts(2)})
 expect(JSON.stringify({state,facts})).toBe(before)
 expect(applyCabins(state,'unknown',facts,module)).toBeNull()
 expect(applyCabins(state,'visit',{...facts,balances:amounts(3)},module)).toBeNull()
 expect(applyCabins(state,'visit',facts,{...module,apply:()=>null})).toBeNull()
})
it.each([-1,0.5,Infinity,NaN])('rejects invalid spending or grants %s',value=>{
 const state={version:2,data:{count:0}}
 for(const field of ['spend','grant'])expect(applyCabins(state,'visit',facts,{...module,apply:()=>({data:{count:1},spend:amounts(),grant:amounts(),[field]:amounts(value)})})).toBeNull()
})

it('starts at v2, validates strict legacy data and rejects unknown actions',()=>{
 expect(initialCabins().version).toBe(2)
 expect(cabinsModule.validate(initialCabins().data,2)).toBe(true)
 for(const data of [null,[],{extra:true},new Date(0)])expect(cabinsModule.validate(data,1)).toBe(false)
 expect(cabinsModule.validate({},1)).toBe(true)
 expect(cabinsModule.validateAction({type:'visit'})).toBe(false)
 expect(applyCabins(initialCabins(),{type:'visit'},facts)).toBeNull()
})
