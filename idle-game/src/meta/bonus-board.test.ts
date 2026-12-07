import { expect,it } from 'vitest'
import { dayOrdinal } from '../core'
import { match3LegalMoves,playMatch3Move } from '../engines'
import { applyCommand,bonusBoardAvailable,bonusBoardKey,bonusBoardReward,createBonusBoard,createInitialState,
  dailyGames,economyConfig,hourlyRate,playBonusBoard,trainingAttempt,type BonusBoardCommand } from './index'

const day='2026-12-07',midnight=dayOrdinal(day)*86_400_000,now=midnight+4*3_600_000
const initial=()=>createInitialState(42,now)
const config=economyConfig
const opening=()=>createBonusBoard(42,day,'morning')
const legal=(board:ReturnType<typeof opening>,tMs:number)=>({...match3LegalMoves(board.board.cells)[0]!,tMs})
function complete(state:ReturnType<typeof initial>,hour:number,attempt:number,qualified=true){
  const correctedNowMs=midnight+hour*3_600_000
  const games=dailyGames(day),id='training-'+hour+'-'+attempt
  const start=applyCommand(state,{type:'START_TRAINING',id,day,attempt,correctedNowMs,games},correctedNowMs,undefined,day)
  if(!start.ok)throw Error(start.error)
  state=start.value.state
  for(const [index,game] of games.entries()){
    const round=applyCommand(state,{type:'TRAINING_ROUND',id,index,game,round:{durationMs:1000,
      difficulty:10,q:qualified?1:0,passedAntiAfk:qualified,interrupted:false},serverToday:day},correctedNowMs,undefined,day)
    if(!round.ok)throw Error(round.error)
    state=round.value.state
  }
  return state
}
it('opens only after a qualifying first training and leaves other zones independent',()=>{
  const state=initial()
  expect(bonusBoardAvailable(state,day,'morning')).toBe(false)
  const morning=complete(state,4,1)
  expect(bonusBoardAvailable(morning,day,'morning')).toBe(true)
  expect(bonusBoardAvailable(morning,day,'day')).toBe(false)
  const later=complete(morning,4,trainingAttempt(morning,day,'morning'))
  expect(Object.keys(later.localClaims).filter(key=>key.startsWith('training-morning'))).toHaveLength(2)
  const used=applyCommand(later,{type:'bonus-board',day,zone:'morning',moves:[]},now,undefined,day)
  if(!used.ok)throw Error(used.error)
  expect(bonusBoardAvailable(used.value.state,day,'morning')).toBe(false)
  expect(bonusBoardAvailable(complete(used.value.state,4,3),day,'morning')).toBe(false)
  const unqualified=complete(state,4,1,false)
  expect(bonusBoardAvailable(complete(unqualified,4,2),day,'morning')).toBe(false)
  expect(bonusBoardAvailable(complete(state,19,1),day,'evening')).toBe(false)
  expect(bonusBoardAvailable(complete(morning,8,1),day,'day')).toBe(true)
})
it('adds time only before expiry, caps it at 90 seconds and enforces move spacing',()=>{
  const board=opening()
  const energy=match3LegalMoves(board.board.cells).find(move=>playMatch3Move(board.board,move)!.collected[0]!>0)!
  expect(playBonusBoard(board,{...energy,tMs:60000})).toBeNull()
  const almost=playBonusBoard(board,{...energy,tMs:59999})!.state
  expect(almost.durationMs).toBeGreaterThan(60000)
  expect(playBonusBoard(almost,legal(almost,60198))).toBeNull()
  expect(playBonusBoard(almost,legal(almost,60199))).not.toBeNull()
  expect(playBonusBoard(almost,legal(almost,almost.durationMs))).toBeNull()
  let next=board
  for(let i=0;i<250;i++)next=playBonusBoard(next,legal(next,i*200))!.state
  expect(next.durationMs).toBe(90000)
  expect(bonusBoardReward(next,11)).toEqual({credits:hourlyRate('credits',11,config),heroXp:hourlyRate('heroXp',11,config),essence:hourlyRate('essence',11,config),crystals:0,equipXp:100})
})
it('grants reward atomically, rejects repeats, a forged or expired game, and prunes old days',()=>{
  const state=complete(initial(),4,1)
  const cmd:BonusBoardCommand={type:'bonus-board',day,zone:'morning',moves:[legal(opening(),0)]}
  expect(applyCommand(state,{...cmd,zone:'day'},now,config,day).ok).toBe(false)
  expect(applyCommand(state,{...cmd,moves:[{...cmd.moves[0]!,tMs:60000}]},now,config,day).ok).toBe(false)
  expect(applyCommand(state,cmd,now,config,'2026-12-08').ok).toBe(false)
  const result=applyCommand(state,cmd,now,config,day)
  if(!result.ok)throw Error(result.error)
  expect(state.bonusBoards).toEqual({})
  const next=result.value.state
  expect(next.bonusBoards[bonusBoardKey(day,cmd.zone)]).toBeDefined()
  expect(applyCommand(next,cmd,now,config,day).ok).toBe(false)
  const later=applyCommand(next,{type:'daily-login'},now,config,'2026-12-14')
  if(!later.ok)throw Error(later.error)
  expect(later.value.state.bonusBoards).toEqual({})
})
