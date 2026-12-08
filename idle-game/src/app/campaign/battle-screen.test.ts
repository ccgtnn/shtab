import { expect,it } from 'vitest'
import type { BattleEvent } from '../../core'
import { battleScreenMs } from './battle-screen'

it('uses 200 screen milliseconds per attack, clamped to 8–30 seconds',()=>{
  const attacks=(count:number):BattleEvent[]=>Array.from({length:count},()=>({type:'attack',tMs:0}))
  expect(battleScreenMs(attacks(120))).toBe(24_000)
  expect(battleScreenMs([])).toBe(8_000)
  expect(battleScreenMs(attacks(1))).toBe(8_000)
  expect(battleScreenMs(attacks(200))).toBe(30_000)
  expect(battleScreenMs([...attacks(120),{type:'ult',tMs:0},{type:'damage',tMs:0}])).toBe(24_000)
})
