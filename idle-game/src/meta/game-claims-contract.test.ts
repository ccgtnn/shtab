import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { economyConfig } from './economy/config'
it('keeps SQL repetition limits equal to the client economy config',()=>{
 const sql=readFileSync('supabase/migrations/20261209213000_tasks_weight.sql','utf8')
 const limits=[...sql.matchAll(/reps_daily_limit constant integer\s*:=\s*(\d+)/g)].map(match=>Number(match[1]))
 expect(limits.length).toBeGreaterThan(0)
 expect(limits.every(limit=>limit===economyConfig.reps.dailyLimit)).toBe(true)
})

it('keeps SQL task weight limits equal to the client economy config',()=>{
 const sql=readFileSync('supabase/migrations/20261209213000_tasks_weight.sql','utf8')
 const limits=[...sql.matchAll(/tasks_daily_weight_cap constant integer\s*:=\s*(\d+)/g)].map(match=>Number(match[1]))
 expect(limits).toHaveLength(2)
 expect(limits.every(limit=>limit===economyConfig.tasks.dailyWeightCap)).toBe(true)
})
