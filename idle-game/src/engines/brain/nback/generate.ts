import { next } from '../../../core'
import { clampDifficulty } from '../staircase'
import { nbackLetters,nbackColors,type NbackChannel,type NbackRound,type NbackStimulus } from './types'
export function nbackDistance(rank:number,difficulty:number) {
  return (rank===5?2:1)+Math.floor((clampDifficulty(difficulty)-1)/20)
}
export function nbackActiveChannels(rank:number):NbackChannel[] {
  return rank===1?['position']:rank===2||rank===4?['position','letter']:['position','letter','color']
}
export function nbackGenerate(seed:number,rank:number,difficulty:number):NbackRound {
  if(!Number.isInteger(rank)||rank<1||rank>5)throw Error('Invalid N-Back rank')
  const d=clampDifficulty(difficulty),n=nbackDistance(rank,d),channels=nbackActiveChannels(rank)
  let rng=seed
  function draw(size:number){const v=next(rng);rng=v.nextState;return Math.floor(v.value*size)}
  function shuffle<T>(values:T[]):T[]{
    for(let i=values.length-1;i>0;i--){const j=draw(i+1),v=values[i]!;values[i]=values[j]!;values[j]=v}
    return values
  }
  // Exactly six targets and, at trap ranks, three non-target N±1 matches
  // per channel in the twenty scored steps. Backtracking avoids incidental matches.
  function sequence(size:number):number[]{
    const traps=rank>=4
    for(let attempt=0;attempt<128;attempt++){
      const schedule=shuffle([...Array<number>(6).fill(1),...Array<number>(traps?3:0).fill(2),...Array<number>(traps?11:14).fill(0)])
      const values:number[]=[],domain=Array.from({length:size},(_,i)=>i)
      let budget=2000
      function visit(index:number):boolean{
        if(index===n+20)return true
        if(--budget<0)return false
        const kind=index<n?-1:schedule[index-n]
        for(const value of shuffle([...domain])){
          if(index>=n){
            const target=value===values[index-n]
            const trap=!target&&[n-1,n+1].some(lag=>lag>0&&index>=lag&&value===values[index-lag])
            if(target!==(kind===1)||(traps&&trap!==(kind===2)))continue
          }
          values.push(value)
          if(visit(index+1))return true
          values.pop()
          if(budget<0)return false
        }
        return false
      }
      if(visit(0))return values
    }
    throw Error('Unable to generate N-Back schedule')
  }
  const position=sequence(9),letter=channels.includes('letter')?sequence(nbackLetters.length):[],color=channels.includes('color')?sequence(nbackColors.length):[]
  const stimuli:NbackStimulus[]=position.map((value,index)=>({position:value,letter:letter[index]??0,color:color[index]??0}))
  return {rank,difficulty:d,n,channels,intervalMs:Math.round(3000-1000*(d-1)/99),showMs:500,stimuli}
}
