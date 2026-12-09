import { expect,it } from 'vitest'
import { battleBark,cabinScreenFacts } from './cabins'
import { applyCommand,createInitialState } from './index'
it('barks leave the combat result, rewards, stats, RNG streams and save untouched',()=>{
 const state=createInitialState(7,0)
 state.heroes.vale={level:10,stars:1,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.heroes.mia={...state.heroes.vale,invested:{credits:0,heroXp:0,essence:0}}
 state.squad=['vale',null,'mia',null,null]
 state.cabins.data.heroes={vale:{trust:10,comfort:1,topics:[],failedTopics:{},chapters:[],clues:[],peekDay:null,arcs:{},flags:[],sceneDay:null}}
 const command={type:'battle-resolve',chapter:1,stage:1,seed:state.campaignRng} as const
 const original=JSON.stringify(state),without=applyCommand(state,command,0)
 expect(without.ok).toBe(true)
 const line=battleBark(state.cabins,cabinScreenFacts(state,null,0),['vale','mia'],state.campaignRng,true)
 expect(line?.heroId).toBe('vale')
 const withLine=applyCommand(state,command,0)
 expect(withLine).toEqual(without)
 expect(JSON.stringify(state)).toBe(original)
})
