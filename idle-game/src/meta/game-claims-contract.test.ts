import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { economyConfig } from './economy/config'
it('keeps SQL repetition limits equal to the client economy config',()=>{
 const sql=readFileSync('supabase/migrations/20261209194000_game_claim_audit.sql','utf8')
 const limits=[...sql.matchAll(/reps_daily_limit constant integer\s*:=\s*(\d+)/g)].map(match=>Number(match[1]))
 expect(limits.length).toBeGreaterThan(0)
 expect(limits.every(limit=>limit===economyConfig.reps.dailyLimit)).toBe(true)
})
