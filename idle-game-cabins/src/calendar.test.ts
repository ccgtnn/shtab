import { expect,it } from 'vitest'
import { dayNumber,dayFromNumber } from './calendar'
const DAY=86400000
const previousDayNumber=(day:string)=>Date.parse(day+'T00:00:00Z')/DAY
const previousDayFromNumber=(n:number)=>new Date(n*DAY).toISOString().slice(0,10)
it('matches both previous conversions for every day from 2020-01-01 through 2040-12-31',()=>{
 const end=Date.parse('2040-12-31T00:00:00Z')
 for(let ms=Date.parse('2020-01-01T00:00:00Z');ms<=end;ms+=DAY){
  const ordinal=ms/DAY,day=previousDayFromNumber(ordinal)
  expect(dayNumber(day),day).toBe(previousDayNumber(day))
  expect(dayFromNumber(ordinal),day).toBe(previousDayFromNumber(ordinal))
  expect(dayFromNumber(dayNumber(day)),day).toBe(day)
 }
})
it('preserves normalization, invalid input, epoch edges and extended-year formatting',()=>{
 for(const day of ['0000-01-01','0099-12-31','1900-02-29','2000-02-29','2025-02-31','2026-04-31','2026-00-01','2026-13-01','2026-01-00','2026-01-32','invalid','-000001-01-01','+010000-01-01'])expect(dayNumber(day),day).toBe(previousDayNumber(day))
 for(const n of [-100000000,-719528,-.5,0,.5,100000000,2932897])expect(dayFromNumber(n),String(n)).toBe(previousDayFromNumber(n))
 for(const n of [NaN,Infinity,-Infinity,100000001])expect(()=>dayFromNumber(n)).toThrow(RangeError)
})
