import { mount,type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach,beforeEach,expect,it,vi } from 'vitest'
import type { BattleEvent,CampaignBattleReceipt,CampaignUnit } from '../../core'
import { createInitialState } from '../../meta'
import BattleView from './BattleView.vue'

const replay=vi.hoisted(()=>vi.fn())
vi.mock('../../meta',async importOriginal=>({...await importOriginal<typeof import('../../meta')>(),replayCampaignBattle:replay}))
let now=0,hidden=false,wrapper:VueWrapper|undefined
const unit=(id:string):CampaignUnit=>({id,heroId:'seira',position:'front',stats:{hp:100,attack:10,defense:10,attackSpeed:1},stars:1,level:1,scale:1})
const receipt:CampaignBattleReceipt={chapter:1,stage:1,seed:42,teamA:[unit('a')],teamB:[unit('b')],winner:'A',durationMs:1500,firstClear:false,freeSummons:0,reward:{credits:0,heroXp:0,essence:0,crystals:0},neuroSync:1,attackMultiplier:1,startingEnergy:0,skillRules:'rarity'}
const events:BattleEvent[]=[
  ...Array.from({length:120},(_,i):BattleEvent=>({type:'attack',tMs:i*10,sourceId:'a',targetId:'b'})),
  {type:'damage',tMs:750,targetId:'b',amount:50,hp:50},
  {type:'damage',tMs:1500,targetId:'a',amount:27,hp:73},
  {type:'damage',tMs:1500,targetId:'b',amount:50,hp:0},
  {type:'end',tMs:1500,winner:'A'},
]
events.sort((a,b)=>a.tMs-b.tMs)
const dispatch=vi.fn(async()=>true)
function show(log=events,battle=receipt){
  replay.mockReturnValue({winner:battle.winner,durationMs:battle.durationMs,events:log})
  wrapper=mount(BattleView,{props:{receipt:battle,state:createInitialState(1,0),busy:false,dispatch}})
  return wrapper
}
async function step(ms:number){now+=ms;vi.advanceTimersByTime(ms);await nextTick()}
async function click(text:string){await wrapper!.findAll('button').find(b=>b.text()===text)!.trigger('click')}
const hp=()=>wrapper!.findAll('[role="meter"]').map(m=>Number(m.attributes('aria-valuenow')))
function visibility(value:boolean){hidden=value;document.dispatchEvent(new Event('visibilitychange'))}
beforeEach(()=>{
  vi.useFakeTimers();now=0;hidden=false;localStorage.clear()
  vi.spyOn(performance,'now').mockImplementation(()=>now)
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden)
})
afterEach(()=>{wrapper?.unmount();wrapper=undefined;vi.restoreAllMocks();vi.useRealTimers();vi.unstubAllGlobals()})

it.each(['×1','×4','Пропустить'])('reaches the same winner and final HP at %s',async mode=>{
  const battle=structuredClone(receipt);show(events,battle)
  if(mode==='Пропустить')await click(mode)
  else {
    await click(mode)
    const duration=mode==='×1'?24_000:6_000
    await step(duration-40);expect(wrapper!.find('h3').exists()).toBe(false)
    await step(40)
  }
  expect(wrapper!.get('h3').text()).toBe('Победа')
  expect(hp()).toEqual([0,73])
  expect(battle).toEqual(receipt)
  expect(wrapper!.text()).not.toContain('/ 90 с')
  expect(vi.getTimerCount()).toBe(0)
})
it('settles the old speed before switching, remembers ×4 and reuses it for another receipt',async()=>{
  show();await step(8_000)
  // No interval has run in this 25 ms yet: the speed click must settle it at ×1.
  now+=25;await click('×4')
  expect(localStorage.getItem('cs_battle_speed')).toBe('4')
  await step(3_960);expect(wrapper!.find('h3').exists()).toBe(false)
  await step(40);expect(wrapper!.get('h3').text()).toBe('Победа')
  await click('Повторить');expect(dispatch).toHaveBeenCalledOnce()
  await wrapper!.setProps({receipt:{...receipt,seed:43}})
  expect(wrapper!.findAll('button').find(b=>b.text()==='×4')!.attributes('aria-pressed')).toBe('true')
  await step(6_000);expect(wrapper!.get('h3').text()).toBe('Победа')
  wrapper!.unmount();show()
  expect(wrapper!.findAll('button').find(b=>b.text()==='×4')!.attributes('aria-pressed')).toBe('true')
})
it('uses elapsed performance time even when callbacks are late',async()=>{
  show();now=12_000;vi.advanceTimersByTime(40);await nextTick()
  expect(hp()).toEqual([50,100])
  now=24_000;vi.advanceTimersByTime(40);await nextTick()
  expect(wrapper!.get('h3').text()).toBe('Победа')
})
it('pauses a hidden tab without a jump on return and removes interval/listener on unmount',async()=>{
  show();await step(8_000);visibility(true)
  expect(vi.getTimerCount()).toBe(0)
  await step(60_000);expect(hp()).toEqual([100,100]);expect(wrapper!.find('h3').exists()).toBe(false)
  visibility(false);await step(15_960);expect(wrapper!.find('h3').exists()).toBe(false)
  await step(40);expect(wrapper!.get('h3').text()).toBe('Победа')
  await wrapper!.setProps({receipt:{...receipt,seed:43}})
  expect(vi.getTimerCount()).toBe(1)
  wrapper!.unmount();expect(vi.getTimerCount()).toBe(0)
  visibility(true);visibility(false);expect(vi.getTimerCount()).toBe(0)
})
it('starts paused when mounted hidden',async()=>{
  hidden=true;show();await step(60_000);expect(vi.getTimerCount()).toBe(0)
  visibility(false);await step(24_000);expect(wrapper!.get('h3').text()).toBe('Победа')
})
it('falls back to ×1 for unknown or unavailable storage and tolerates failed writes',async()=>{
  localStorage.setItem('cs_battle_speed','8');show()
  expect(wrapper!.findAll('button').find(b=>b.text()==='×1')!.attributes('aria-pressed')).toBe('true')
  wrapper!.unmount()
  vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('Unavailable')})
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('Unavailable')})
  show();await click('×2')
  expect(wrapper!.findAll('button').find(b=>b.text()==='×2')!.attributes('aria-pressed')).toBe('true')
})
it('groups damage within 250 screen ms without restarting it, separates healing and preserves ult for 900 ms',async()=>{
  show([
    {type:'ult',tMs:10,sourceId:'b'},
    {type:'damage',tMs:10,targetId:'b',amount:10,hp:90},
    {type:'damage',tMs:30,targetId:'b',amount:15,hp:75},
    {type:'heal',tMs:30,targetId:'b',amount:5,hp:80},
    {type:'damage',tMs:50,targetId:'b',amount:20,hp:60},
  ],{...receipt,durationMs:1_000})
  await step(120);const first=wrapper!.get('.battle-float.damage').element
  await step(160)
  expect(wrapper!.get('.battle-float.damage').text()).toBe('−25')
  expect(wrapper!.get('.battle-float.damage').element).toBe(first)
  expect(wrapper!.get('.battle-float.heal').text()).toBe('+5')
  expect(wrapper!.get('.ult-flash').text()).toBe('Ульта')
  await step(160);expect(wrapper!.findAll('.battle-float.damage')).toHaveLength(2)
  await step(320);expect(wrapper!.findAll('.battle-float.damage')).toHaveLength(2)
  await step(40);expect(wrapper!.findAll('.battle-float.damage').map(f=>f.text())).toEqual(['−20'])
  expect(wrapper!.find('.ult-active').exists()).toBe(true)
  await step(200);expect(wrapper!.find('.ult-active').exists()).toBe(false)
  expect(wrapper!.find('.ult-flash').exists()).toBe(false)
})
it('keeps reduced motion free of floating amounts and portrait highlights',async()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}))
  show([{type:'ult',tMs:10,sourceId:'b'},{type:'damage',tMs:10,targetId:'b',amount:10,hp:90}])
  await step(200)
  expect(wrapper!.find('.battle-float').exists()).toBe(false)
  expect(wrapper!.find('.ult-flash').exists()).toBe(false)
  expect(wrapper!.find('.ult-active').exists()).toBe(false)
  expect(hp()).toEqual([90,100])
})
it('keeps the timeout explanation in the result',async()=>{
  show([{type:'end',tMs:90_000,winner:'timeout'}],{...receipt,durationMs:90_000,winner:'timeout'})
  await click('Пропустить');expect(wrapper!.text()).toContain('Время вышло.')
})

it('shows Phoenix, exile opacity and a visible heat counter from the battle log',async()=>{
 show([
  {type:'status-add',tMs:0,targetId:'a',status:'phoenix',stacks:1},
  {type:'status-add',tMs:0,targetId:'a',status:'heat',stacks:10},
  {type:'status-add',tMs:0,targetId:'b',status:'exile',stacks:1},
  {type:'status-remove',tMs:100,targetId:'b',status:'exile'},
 ])
 await nextTick()
 expect(wrapper!.text()).toContain('Феникс')
 expect(wrapper!.text()).toContain('За дверью')
 expect(wrapper!.get('[title="heat"]').text()).toBe('♨ Жар10')
 expect(wrapper!.findAll('.battle-unit')[0]!.classes()).toContain('exiled')
 await click('Пропустить')
 expect(wrapper!.find('.battle-unit.exiled').exists()).toBe(false)
})

it('places the bomb countdown over the portrait and removes it on detonation',async()=>{
 show([{type:'status-add',tMs:0,targetId:'a',status:'bomb:1',stacks:1,expiresAtMs:1200},{type:'status-remove',tMs:1200,targetId:'a',status:'bomb:1'},{type:'end',tMs:1500,winner:'A'}])
 await nextTick()
 expect(wrapper!.get('.battle-face .bomb-timers').text()).toBe('Бомба 2с')
 await click('Пропустить')
 expect(wrapper!.find('.bomb-timers').exists()).toBe(false)
})
