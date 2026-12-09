import { type CompartmentId, type SaveState,isSummonOnly } from '../../meta'
export const LIGHT_LEVEL=2
export const SHIP_WIDTH=1080
export const SHIP_HEIGHT=1935
export const BAND_LEFT=27.5
export const BAND_RIGHT=72.7
export interface ShipBand { id:CompartmentId; label:string; top:number; bottom:number }
export const shipBands:readonly ShipBand[]=[
  {id:'bridge',label:'Мостик',top:11.1,bottom:23.6},
  {id:'synchronizer',label:'Синхронизатор',top:24.8,bottom:34.1},
  {id:'armory',label:'Оружейная',top:35.2,bottom:44.6},
  {id:'cabins',label:'Каюты',top:45.7,bottom:55.0},
  {id:'reactor',label:'Реактор',top:56.2,bottom:65.5},
  {id:'storage',label:'Хранилище',top:66.7,bottom:76.0},
  {id:'engines',label:'Двигатели',top:77.2,bottom:86.5},
]
const pct=(value:number)=>Number(value.toFixed(1))+'%'
export function bandClip(band:ShipBand){
  return 'inset('+[pct(band.top),pct(100-BAND_RIGHT),pct(100-band.bottom),pct(BAND_LEFT)].join(' ')+')'
}
export function bandPosition(band:ShipBand){
  return {top:pct((band.top+band.bottom)/2),height:pct(band.bottom-band.top),left:pct(BAND_LEFT),width:pct(BAND_RIGHT-BAND_LEFT)}
}
export function visibleBands(levels:SaveState['compartments']){
  return shipBands.filter(b=>levels[b.id]>=LIGHT_LEVEL)
}
// No separate Beyond faces yet: use the splash with the top crop in portrait CSS.
export function artUrl(name:string){
  const heroId=name.startsWith('hero-')&&name.endsWith('-face')?name.slice(5,-5):''
  const asset=name==='faction-beyond'?'nav-beyond':isSummonOnly(heroId)?name.slice(0,-5):name
  return import.meta.env.BASE_URL+'art/'+asset+'.webp'
}
