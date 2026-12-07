export function powerComparison(ours:number,enemies:number){
 const ratio=enemies>0?ours/enemies:ours>0?Infinity:1
 const color=ratio<.9?'red':ratio>1.1?'green':'yellow'
 const share=ours+enemies>0?100*ours/(ours+enemies):50
 return {color,share,label:color==='green'?'Преимущество отряда':color==='red'?'Противник сильнее':'Силы примерно равны'}
}
