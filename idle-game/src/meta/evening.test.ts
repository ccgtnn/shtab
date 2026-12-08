import { dayOrdinal,DAY_MS } from '../core'
import { expect,it } from 'vitest'
import { createInitialState,eveningPhase,eveningCompanion,eveningIndex,zeroInvestment } from './index'
const at=(h:number,m=0)=>dayOrdinal('2026-12-08')*DAY_MS+(h-5)*3600000+m*60000
it.each([[21,59,'day'],[22,0,'evening'],[23,0,'sleep'],[3,59,'sleep'],[4,0,'day']] as const)('phase at %s:%s follows corrected UTC+5 time',(h,m,phase)=>{expect(eveningPhase(at(h,m))).toBe(phase)})
it('selects only owned heroes deterministically and does not consume game RNG or change saves',()=>{
 const state=createInitialState(42,0);expect(eveningCompanion(state,'2026-12-08')).toBeNull()
 for(const id of ['mia','lyra'])state.heroes[id]={level:1,stars:1,breakthroughs:[],invested:zeroInvestment()}
 const copy=JSON.stringify(state),first=eveningCompanion(state,'2026-12-08')
 expect(['mia','lyra']).toContain(first!.id)
 expect(eveningCompanion(JSON.parse(copy),'2026-12-08')).toEqual(first)
 expect(eveningIndex('2026-12-08',4,'phrase')).toBe(eveningIndex('2026-12-08',4,'phrase'))
 expect(JSON.stringify(state)).toBe(copy)
})
