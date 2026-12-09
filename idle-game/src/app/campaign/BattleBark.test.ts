import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach,beforeEach,expect,it,vi } from 'vitest'
import * as meta from '../../meta'
import type { CampaignBattleReceipt } from '../../core'
import BattleView from './BattleView.vue'
const pickBark=vi.fn()
const line={heroId:'vale',mood:'calm' as const,text:'Победим — с тебя молоко. Две бутылки.'}
const receipt:CampaignBattleReceipt={chapter:1,stage:20,seed:87,teamA:[{id:'A-0',heroId:'vale',position:'front',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},stars:1,level:1,scale:1}],teamB:[{id:'B-0',heroId:'mia',position:'back',stats:{hp:1000,attack:100,defense:0,attackSpeed:1},stars:1,level:1,scale:1}],winner:'A',durationMs:90000,firstClear:false,freeSummons:0,reward:{credits:0,heroXp:0,essence:0,crystals:0},neuroSync:1,attackMultiplier:1,startingEnergy:0,skillRules:'rarity'}
let now=0
let screen:ReturnType<typeof mount>|undefined
beforeEach(()=>{
 vi.useFakeTimers();now=0
 vi.spyOn(performance,'now').mockImplementation(()=>now)
 pickBark.mockReset().mockReturnValue(line)
 vi.spyOn(meta,'createBattleBarkSession').mockReturnValue(pickBark)
 vi.spyOn(meta,'replayCampaignBattle').mockReturnValue({winner:'A',durationMs:90000,events:[{tMs:100,type:'damage',sourceId:'B-0',targetId:'A-0',hp:900,maxHp:1000,amount:100}]})
})
afterEach(()=>{screen?.unmount();screen=undefined;vi.restoreAllMocks();vi.useRealTimers()})
it.each([false,true])('shows a cosmetic bubble at the portrait for three wall-clock seconds while combat runs (tower=%s)',async tower=>{
 const state=meta.createInitialState(7,0),facts=meta.cabinScreenFacts(state,null,0)
 screen=mount(BattleView,{props:{tower,receipt,state,cabinFacts:facts,busy:false,dispatch:async()=>true}})
 expect(pickBark).toHaveBeenCalledExactlyOnceWith(state.cabins,facts,['vale'],87,true)
 await nextTick()
 expect(screen.get('.battle-face .battle-bark').text()).toBe(line.text)
 now=2999;vi.advanceTimersByTime(2999);await nextTick()
 expect(screen.find('.battle-bark').exists()).toBe(true)
 expect(screen.findAll('[role="meter"]').some(meter=>meter.attributes('aria-valuenow')==='900')).toBe(true)
 now=3000;vi.advanceTimersByTime(1);await nextTick()
 expect(screen.find('.battle-bark').exists()).toBe(false)
})
it('dismisses on tap, clears its timer on unmount and does not reroll on unrelated state refresh',async()=>{
 const state=meta.createInitialState(7,0)
 screen=mount(BattleView,{props:{receipt,state,busy:false,dispatch:async()=>true}})
 await screen.setProps({state:{...state}})
 expect(pickBark).toHaveBeenCalledOnce()
 await screen.get('.battle-bark').trigger('click')
 expect(screen.find('.battle-bark').exists()).toBe(false)
 screen.unmount();screen=undefined
 expect(vi.getTimerCount()).toBe(0)
})

it('rolls again on a new seed and on an explicit same-seed retry, clearing the old bubble timer',async()=>{
 const state=meta.createInitialState(7,0)
 screen=mount(BattleView,{props:{receipt,state,busy:false,dispatch:async()=>true}})
 await screen.setProps({receipt:{...receipt,seed:88}})
 expect(pickBark).toHaveBeenCalledTimes(2)
 await screen.findAll('button').find(button=>button.text()==='Пропустить')!.trigger('click')
 await screen.findAll('button').find(button=>button.text()==='Повторить')!.trigger('click')
 await nextTick()
 expect(pickBark).toHaveBeenCalledTimes(3)
 expect(screen.find('.battle-bark').exists()).toBe(true)
})
it('also calls the bridge at the start of the live tower board battle',async()=>{
 const {default:TowerBoardBattle}=await import('../rift/TowerBoardBattle.vue')
 const {towerTestState}=await import('../../../tools/tower-test-fixture')
 const state=towerTestState();state.towerFloor=9
 state.heroes.vale={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 state.squad[0]='vale'
 const prepared=meta.prepareTowerBattle(state,10,'2026-12-07')!
 expect(prepared).not.toBeNull()
 const facts=meta.cabinScreenFacts(state,null,0)
 localStorage.setItem('cs_tower_board_help','1')
 screen=mount(TowerBoardBattle,{props:{floor:10,day:'2026-12-07',prepared,cabins:state.cabins,cabinFacts:facts,submit:async()=>null}})
 await nextTick()
 expect(pickBark).toHaveBeenCalledExactlyOnceWith(state.cabins,facts,prepared.receipt.teamA.map(unit=>unit.heroId),prepared.receipt.seed,true)
 expect(screen.get('.rift-face .battle-bark').text()).toBe(line.text)
 now=3000;vi.advanceTimersByTime(3000);await nextTick()
 expect(screen.find('.battle-bark').exists()).toBe(false)
})
