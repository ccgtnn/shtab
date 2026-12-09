import { expect,it } from 'vitest'
import { applyCommand,createInitialState,grantItems,zeroAmounts,afkRate,economyConfig,migrateEnvelope,CURRENT_SCHEMA,type SaveState,type GiftRewards } from './index'
import { allReward } from './economy/rewards'
const now=1796601600000
function open(state:SaveState,itemId:string,count=1,heroId?:string) {
 const result=applyCommand(state,{type:'open-item',itemId,count,...(heroId?{heroId}:{})},now)
 if(!result.ok)throw Error(result.error)
 return result.value
}
const give=(state:SaveState,itemId:string,count=1)=>{expect(grantItems(state,[{itemId,count}])).toBe(true)}
it('opens the update gift into crystals and an unopened ticket, then ticket into freeSummons',()=>{
 const state=createInitialState(42,now)
 const result=open(state,'gift')
 expect(result.state.balances.crystals).toBe(300)
 expect(result.state.inventory).toEqual({ticket:1})
 expect(result.state.inventoryGifts).toEqual({})
 expect(result.state.freeSummons).toBe(0)
 expect(open(result.state,'ticket').state.freeSummons).toBe(1)
 expect(state.inventory.gift).toBe(1)
 expect(applyCommand(result.state,{type:'open-item',itemId:'gift'},now).ok).toBe(false)
})
it('grants different fixed gifts without overwriting prior contents or mutating grant arguments',()=>{
 const state=createInitialState(42,now)
 const rewards:GiftRewards={resources:{...zeroAmounts(),crystals:20,credits:100},items:{ticket:2,'capsule-24':1},equipment:[{slot:'weapon',rarity:'legendary',faction:'forge'}]}
 expect(grantItems(state,[{itemId:'gift',count:2,rewards}])).toBe(true)
 rewards.resources.crystals=999
 const result=open(state,'gift-1',2)
 expect(result.reward.crystals).toBe(40)
 expect(result.state.inventory.gift).toBe(1)
 expect(result.state.inventory.ticket).toBe(4)
 expect(result.state.inventory['capsule-24']).toBe(2)
 expect(result.state.equipment.items).toHaveLength(2)
 expect(new Set(result.state.equipment.items.map(item=>item.id)).size).toBe(2)
})
it('validates an entire grant and rejects invalid or excessive open counts atomically',()=>{
 const state=createInitialState(42,now)
 const copy=JSON.stringify(state)
 expect(grantItems(state,[{itemId:'ticket',count:2},{itemId:'unknown',count:1}])).toBe(false)
 expect(JSON.stringify(state)).toBe(copy)
 for(const count of [0,-1,1.5,2,Infinity]){
  expect(applyCommand(state,{type:'open-item',itemId:'gift',count},now).ok).toBe(false)
  expect(JSON.stringify(state)).toBe(copy)
 }
 expect(applyCommand(state,{type:'open-item',itemId:'__proto__'},now).ok).toBe(false)
})
it('opens a complete stack of tickets once, preserving unrelated items',()=>{
 const state=createInitialState(42,now);give(state,'ticket',7)
 const result=open(state,'ticket',7)
 expect(result.state.freeSummons).toBe(7)
 expect(result.state.inventory).toEqual({gift:1})
})
it('capsules use the current chapter and AFK rate at opening, leave bank and gear untouched',()=>{
 for(const [id,hours] of [['capsule-8',8],['capsule-24',24]] as const){
  const state=createInitialState(42,now);give(state,id,2)
  state.maxReachedChapter=20;state.campaign={chapter:20,stage:1};state.afkBank=3
  const expected=allReward(state,hours*2*afkRate(state,economyConfig)/24,economyConfig)
  const result=open(state,id,2)
  expect(result.reward).toEqual(expected)
  expect(result.state.afkBank).toBe(3)
  expect(result.state.equipment).toEqual(state.equipment)
 }
})
it('SSR tokens reject other rarities, max stars and an overflowing stack without consumption',()=>{
 const state=createInitialState(42,now);give(state,'ssr-token',2)
 for(const heroId of [undefined,'mia','unknown']){
  expect(applyCommand(state,{type:'open-item',itemId:'ssr-token',heroId},now).ok).toBe(false)
 }
 state.heroes.lyra={level:1,stars:4,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 expect(applyCommand(state,{type:'open-item',itemId:'ssr-token',count:2,heroId:'lyra'},now).ok).toBe(false)
 const result=open(state,'ssr-token',1,'lyra').state
 expect(result.heroes.lyra?.stars).toBe(5)
 expect(result.inventory['ssr-token']).toBe(1)
 expect(applyCommand(result,{type:'open-item',itemId:'ssr-token',heroId:'lyra'},now).ok).toBe(false)
 expect(open(result,'ssr-token',1,'nox').state.heroes.nox?.stars).toBe(1)
})
it('gear boxes use the shared deterministic RNG and a minimum rarity',()=>{
 const state=createInitialState(42,now)
 give(state,'gear-box-epic',3);give(state,'gear-box-legendary',2)
 const epic=open(state,'gear-box-epic',3)
 expect(epic.state.equipment.items.every(item=>['epic','legendary','mythic'].includes(item.rarity))).toBe(true)
 const legendary=open(epic.state,'gear-box-legendary',2)
 expect(legendary.state.equipment.lastDrops).toHaveLength(2)
 expect(legendary.state.equipment.lastDrops.every(drop=>['legendary','mythic'].includes(drop.item.rarity))).toBe(true)
 expect(open(state,'gear-box-epic',3)).toEqual(epic)
 expect(epic.state.equipment.rng).not.toBe(state.equipment.rng)
})
it('migrates v16 with one fixed update gift and preserves resonance, tower and chest history',()=>{
 const {inventory,inventorySerial,inventoryGifts,...legacy}=createInitialState(42,now)
 void inventory;void inventorySerial;void inventoryGifts
 const old={...legacy,schemaVersion:16,towerFloor:75}
 const result=migrateEnvelope({schemaVersion:16,savedAtMs:now,data:old})
 expect(result).toEqual({ok:true,value:{schemaVersion:CURRENT_SCHEMA,savedAtMs:now,data:{...createInitialState(42,now),cabins:{version:1,data:{}},towerFloor:75}}})
})


it('chapter bosses grant a capsule only on the first clear',()=>{
 const state=createInitialState(42,now)
 state.campaign={chapter:1,stage:20}
 for(const id of ['seira','gretta','lyra','mia','selena'])state.heroes[id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad=['seira','gretta','lyra','mia','selena']
 const first=applyCommand(state,{type:'battle-resolve',chapter:1,stage:20,seed:state.campaignRng},now)
 if(!first.ok)throw Error(first.error)
 expect(first.value.state.inventory['capsule-8']).toBe(1)
 const repeat=applyCommand(first.value.state,{type:'battle-resolve',chapter:1,stage:20,seed:first.value.state.campaignRng},now)
 if(!repeat.ok)throw Error(repeat.error)
 expect(repeat.value.state.inventory['capsule-8']).toBe(1)
})

it('opens every fixed gift in one atomic command, aggregates gear and leaves contained items unopened',()=>{
 const state=createInitialState(42,now)
 const gift:GiftRewards={resources:{...zeroAmounts(),credits:11,crystals:7},items:{ticket:2,'capsule-8':1},equipment:[{slot:'weapon',rarity:'legendary',faction:'forge'}]}
 expect(grantItems(state,[{itemId:'gift',count:2,rewards:gift},{itemId:'gift',count:1,rewards:gift}])).toBe(true)
 const before=JSON.stringify(state),result=applyCommand(state,{type:'open-gifts'},now)
 expect(JSON.stringify(state)).toBe(before)
 if(!result.ok)throw Error(result.error)
 expect(result.value.reward).toEqual({...zeroAmounts(),credits:33,crystals:321})
 expect(result.value.state.inventory).toEqual({ticket:7,'capsule-8':3})
 expect(result.value.state.inventoryGifts).toEqual({})
 expect(result.value.state.freeSummons).toBe(0)
 expect(result.value.state.equipment.lastDrops).toHaveLength(3)
 expect(result.value.state.equipment.items).toHaveLength(3)
 expect(result.value.state.equipment.rng).toBe(state.equipment.rng)
 expect(applyCommand(result.value.state,{type:'open-gifts'},now).ok).toBe(false)
})
it('discards the whole opening on an invalid later gift or combined overflow',()=>{
 for(const invalid of ['missing','bad','overflow'] as const){
  const state=createInitialState(42,now)
  grantItems(state,[{itemId:'gift',count:1,rewards:{resources:{...zeroAmounts(),crystals:20},items:{ticket:2},equipment:[{slot:'shield',rarity:'rare'}]}}])
  if(invalid==='missing')delete state.inventoryGifts['gift-1']
  if(invalid==='bad')state.inventoryGifts['gift-1']!.resources.crystals=-1
  if(invalid==='overflow')state.balances.crystals=Number.MAX_SAFE_INTEGER-310
  const before=JSON.stringify(state)
  expect(applyCommand(state,{type:'open-gifts'},now).ok).toBe(false)
  expect(JSON.stringify(state)).toBe(before)
 }
})
