const DAY=86400000
// Gregorian civil-day conversion. Cabins have no dependency on the game's clock.
export function dayNumber(day:string):number {
 const match=/^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})$/.exec(day)
 if(!match||match[1]==='-000000')return NaN
 const year=Number(match[1]),month=Number(match[2]),date=Number(match[3])
 if(month<1||month>12||date<1||date>31)return NaN
 const y=year-(month<=2?1:0),era=Math.floor(y/400),yoe=y-era*400,mp=month+(month>2?-3:9)
 const ordinal=era*146097+yoe*365+Math.floor(yoe/4)-Math.floor(yoe/100)+Math.floor((153*mp+2)/5)+date-1-719468
 return Math.abs(ordinal)<=100000000?ordinal:NaN
}
export function dayFromNumber(n:number):string {
 const ms=Math.trunc(n*DAY)
 if(!Number.isFinite(ms)||Math.abs(ms)>8640000000000000)throw RangeError('Invalid time value')
 const z=Math.floor(ms/DAY)+719468,era=Math.floor(z/146097),doe=z-era*146097
 const yoe=Math.floor((doe-Math.floor(doe/1460)+Math.floor(doe/36524)-Math.floor(doe/146096))/365)
 const doy=doe-(365*yoe+Math.floor(yoe/4)-Math.floor(yoe/100)),mp=Math.floor((5*doy+2)/153)
 const date=doy-Math.floor((153*mp+2)/5)+1,month=mp+(mp<10?3:-9),year=yoe+era*400+(month<=2?1:0)
 const yearText=year>=0&&year<=9999?String(year).padStart(4,'0'):(year<0?'-':'+')+String(Math.abs(year)).padStart(6,'0')
 return [yearText,String(month).padStart(2,'0'),String(date).padStart(2,'0')].join('-').slice(0,10)
}
