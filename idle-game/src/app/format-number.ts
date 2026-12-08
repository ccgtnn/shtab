const locale='ru-RU'
const integer=new Intl.NumberFormat(locale,{maximumFractionDigits:0})
const decimal=new Intl.NumberFormat(locale,{maximumFractionDigits:1})
const speed=new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2})
const normalize=(text:string)=>text.replace(/[\u00a0\u202f]/g,' ').replace(/^[−-]0(?=,|$)/,'0')
export const formatInteger=(value:number)=>normalize(integer.format(value))
export const formatDecimal=(value:number)=>normalize(decimal.format(value))
export const formatSpeed=(value:number)=>normalize(speed.format(value))

const plural=new Intl.PluralRules(locale)
export function formatNights(count:number){
 const form=plural.select(count)
 return formatInteger(count)+' '+(form==='one'?'ночь':form==='few'?'ночи':'ночей')
}
