import { next } from '../../../core'
import { clampDifficulty } from '../staircase'
import { colors,shapes,patterns,similarity,type CardFace,type MemoryCard,type MemoryRound } from './types'
export const cardFaces:readonly CardFace[]=shapes.flatMap(shape=>colors.flatMap(color=>patterns.flatMap(pattern=>([1,2,3] as const).map(count=>({shape,color,pattern,count})))))
export function memoryGenerate(seed:number,rank:number,difficulty:number):MemoryRound {
  if(!Number.isInteger(rank)||rank<1||rank>5)throw Error('Invalid memory rank')
  const d=clampDifficulty(difficulty), t=(d-1)/99
  const sizes=rank===3?[[3,4],[3,5],[4,6],[5,6],[6,6]]:[[3,4],[4,4],[4,5],[5,6],[6,6]]
  const [columns,rows]=sizes[Math.min(4,Math.floor(t*5))]!
  const groupSize=rank===3?3:2
  const groups=columns!*rows!/groupSize
  let rng=seed
  function draw(n:number){const v=next(rng);rng=v.nextState;return Math.floor(v.value*n)}
  const representatives:CardFace[]=[], cards:MemoryCard[]=[]
  for(let group=0;group<groups;group++){
    const candidates=cardFaces.filter(face=>!representatives.some(other=>rank===2?other.shape===face.shape&&other.count===face.count:similarity(other,face)===4))
    // Low d: minimize overlap; high d: favor a near twin differing in exactly one feature.
    const twin=representatives.length>0&&draw(100)<t*100
    let best=-Infinity, choices:CardFace[]=[]
    for(const face of candidates){
      const overlaps=representatives.map(other=>similarity(other,face))
      const score=twin ? Math.max(...overlaps) : -overlaps.reduce((sum,n)=>sum+n*n,0)
      if(score>best){best=score;choices=[]}
      if(score===best)choices.push(face)
    }
    const first=choices[draw(choices.length)]!
    representatives.push(first)
    for(let j=0;j<groupSize;j++){
      const face=rank===2&&j===1?{...first,color:colors.filter(c=>c!==first.color)[draw(colors.length-1)]!,pattern:patterns.filter(p=>p!==first.pattern)[draw(patterns.length-1)]!}:first
      cards.push({id:cards.length,group,face:{...face}})
    }
  }
  for(let j=cards.length-1;j>0;j--){const k=draw(j+1),card=cards[j]!;cards[j]=cards[k]!;cards[k]=card}
  return {rank,difficulty:d,columns:columns!,rows:rows!,cards,groupSize,limitMs:Math.round(180000-90000*t),
    previewMs:rank===5?Math.round(3000-1500*t):0,maxErrors:rank===5?Math.round(12-8*t):null,swapSeed:rng}
}
