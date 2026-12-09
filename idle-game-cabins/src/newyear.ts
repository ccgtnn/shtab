import { hash,relationship,trustData } from './trust'
import type { CabinsState,CabinsFacts } from './logic'
import { holidayGreetings,newYearScenes } from './content/newyear'
export function cabinHolidayYear(day:string|null|undefined,scene=false):string|null {
 if(!day||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null
 const month=day.slice(5,7),date=day.slice(8)
 if(scene)return month==='12'&&date==='31'?day.slice(0,4):month==='01'&&date<='14'&&date>='01'?String(Number(day.slice(0,4))-1):null
 return month==='12'&&date>='18'&&date<='31'?day.slice(0,4):null
}
export const newYearGiftDay=(year:string,heroId:string)=>year+'-12-'+String(24+hash(year+'|'+heroId+'|ny-gift')%8)
export const newYearGiftCrystals=(trust:number)=>trust>=100?1000:trust>=50?500:trust>=25?300:0
export function holidayGreeting(day:string|null|undefined,id:string):string|null {
 if(!cabinHolidayYear(day))return null
 const lines=id==='vale'?holidayGreetings.vale:id==='echo'?holidayGreetings.echo:holidayGreetings.common
 return lines[hash(day+'|'+id)%lines.length]!
}
export function newYearGiftAvailable(state:CabinsState,facts:CabinsFacts,id:string){
 const year=cabinHolidayYear(facts.serverDay)
 return !!year&&facts.ownedHeroes.includes(id)&&relationship(state,id).trust>=25&&facts.serverDay===newYearGiftDay(year,id)&&!trustData(state).nyGifts[year]?.includes(id)
}
export function newYearSceneAvailable(state:CabinsState,facts:CabinsFacts,id:string){
 const year=cabinHolidayYear(facts.serverDay,true)
 return !!year&&(id==='vale'||id==='echo')&&facts.ownedHeroes.includes(id)&&relationship(state,id).trust>=25&&!trustData(state).nyScenes[year]?.includes(id)
}
export const newYearScene=(id:string)=>id==='vale'?newYearScenes.vale:id==='echo'?newYearScenes.echo:[]
