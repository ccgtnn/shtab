import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { afkStatus,applyCommand,createInitialState,economyConfig,settleAfk,afkRate,storageHours } from './index'
const hour=3600000
it('AFK full timestamp follows actual settlement, bank, engines and storage',()=>{
  const s=createInitialState(42,0)
  expect(afkStatus(s,economyConfig)).toEqual({afk_settled_at_ms:0,afk_full_at_ms:12*hour})
  s.balances.credits=10000
  const upgraded=applyCommand(s,{type:'UPGRADE_COMPARTMENT',id:'engines'},6*hour)
  if(!upgraded.ok)throw Error(upgraded.error)
  const state=upgraded.value.state,status=afkStatus(state,economyConfig)
  expect(status.afk_settled_at_ms).toBe(6*hour)
  expect(status.afk_full_at_ms).toBeGreaterThan(6*hour)
  const cap=storageHours(state,economyConfig)*afkRate(state,economyConfig,'1970-01-01')/24
  const before={...state},at={...state}
  settleAfk(before,status.afk_full_at_ms-1,economyConfig,'1970-01-01')
  settleAfk(at,status.afk_full_at_ms,economyConfig,'1970-01-01')
  expect(before.afkBank).toBeLessThan(cap)
  expect(at.afkBank).toBeCloseTo(cap,10)
  expect(afkStatus(at,economyConfig).afk_full_at_ms).toBe(at.afkLastSettledAtMs)
  const collected=applyCommand(at,{type:'COLLECT_AFK'},status.afk_full_at_ms)
  if(!collected.ok)throw Error(collected.error)
  expect(afkStatus(collected.value.state,economyConfig).afk_full_at_ms).toBe(status.afk_full_at_ms+12*hour)
})
it('SQL zone boundaries and UTC offset mirror the game config',()=>{
  const sql=readFileSync('supabase/migrations/20261208170000_game_sleep_week.sql','utf8')
  const rows=[...sql.matchAll(/\('(morning|day|evening)',(\d+),(\d+)\)/g)]
  expect(Object.fromEntries(rows.map(m=>[m[1],[Number(m[2]),Number(m[3])]]))).toEqual(economyConfig.training.zones)
  expect(Number(sql.match(/interval '(\d+) hours'/)?.[1])).toBe(economyConfig.training.utcOffsetHours)
})
