import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { createBattleBarkSession,initialCabins,emptyRelationship,trustData,type CabinsFacts } from './logic'
import { battleBarkContent } from './content/battle-barks'
const facts:CabinsFacts={serverDay:'2026-12-09',nowMs:0,ownedHeroes:['vale','echo'],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}}
const state=(trust=10,id='vale')=>{const s=initialCabins();trustData(s).heroes[id]={...emptyRelationship(),trust};return s}
const late={...facts,yesterday:{day:'2026-12-08',sleep_logged:true,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:false}}
it('uses the 35% boundary and always speaks at a chapter boss',()=>{
 const s=state()
 expect(createBattleBarkSession()(s,facts,['vale'],87,false)).not.toBeNull() // roll 34
 expect(createBattleBarkSession()(s,facts,['vale'],77,false)).toBeNull() // roll 35
 expect(createBattleBarkSession()(s,facts,['vale'],77,true)?.heroId).toBe('vale')
})
it('is deterministic for identical seed sequences and session history, without changing inputs',()=>{
 const s=state(80);trustData(s).heroes.echo={...emptyRelationship(),trust:40}
 const before=JSON.stringify({s,facts}),a=createBattleBarkSession(),b=createBattleBarkSession()
 const seeds=[87,77,1,2,3,87]
 expect(seeds.map(seed=>a(s,facts,['vale','echo'],seed,true))).toEqual(seeds.map(seed=>b(s,facts,['vale','echo'],seed,true)))
 expect(JSON.stringify({s,facts})).toBe(before)
})
it('requires a received squad heroine with trust at least ten and authored lines',()=>{
 expect(createBattleBarkSession()(state(9),facts,['vale'],87,true)).toBeNull()
 expect(createBattleBarkSession()(state(10),facts,['vale'],87,true)?.heroId).toBe('vale')
 expect(createBattleBarkSession()(state(100),facts,['echo'],87,true)).toBeNull()
 expect(createBattleBarkSession()(state(100,'lyra'),facts,['lyra'],87,true)).toBeNull()
 expect(createBattleBarkSession()(state(100),facts,[],87,true)).toBeNull()
})
it('uses flags before late sleep, and late sleep before the trust tier',()=>{
 const s=state(80),room=trustData(s).heroes.vale!
 room.flags=['vale_milk_brought','vale_name_known']
 const flagged=createBattleBarkSession()(s,late,['vale'],87,true)!
 expect(battleBarkContent.vale!.flags.filter(row=>room.flags.includes(row.flag)).map(row=>row.text)).toContain(flagged.text)
 room.flags=[]
 expect(battleBarkContent.vale!.late).toContain(createBattleBarkSession()(s,late,['vale'],87,true)!.text)
 expect(battleBarkContent.vale!.high).toContain(createBattleBarkSession()(s,facts,['vale'],87,true)!.text)
})
it.each([[10,'low'],[39,'low'],[40,'middle'],[74,'middle'],[75,'high'],[100,'high']] as const)('uses the trust tier at %s',(trust,tier)=>{
 expect(battleBarkContent.echo![tier]).toContain(createBattleBarkSession()(state(trust,'echo'),facts,['echo'],87,true)!.text)
})
it('does not repeat across consecutive battles, including identical seeds and singleton priority pools',()=>{
 const choose=createBattleBarkSession(),s=state(80,'echo')
 const first=choose(s,late,['echo'],87,true)!,second=choose(s,late,['echo'],87,true)!
 expect(first.text).toBe(battleBarkContent.echo!.late[0])
 expect(second.text).not.toBe(first.text);expect(battleBarkContent.echo!.high).toContain(second.text)
 const newSession=createBattleBarkSession()
 expect(newSession(s,late,['echo'],87,true)).toEqual(first)
 const vale=state(80);trustData(vale).heroes.vale!.flags=['vale_milk_brought']
 const pick=createBattleBarkSession(),a=pick(vale,late,['vale'],87,true)!,b=pick(vale,late,['vale'],87,true)!
 expect(a.text).toBe(battleBarkContent.vale!.flags[0]!.text);expect(battleBarkContent.vale!.late).toContain(b.text)
})
it('a silent battle breaks the consecutive-repeat restriction',()=>{
 const choose=createBattleBarkSession(),s=state(80,'echo')
 const first=choose(s,late,['echo'],87,true)
 expect(choose(s,late,['echo'],77,false)).toBeNull()
 expect(choose(s,late,['echo'],87,true)).toEqual(first)
})
it('all bark texts equal the battle section of the source, in order',()=>{
 const source=readFileSync('idle-game-cabins/content-src/vale-story.md','utf8').split('## Реплики перед боем')[1]!
 const authored=[...source.matchAll(/^- (?:`[a-z0-9_]+` — )?«(.*)»$/gm)].map(match=>match[1])
 const data=Object.values(battleBarkContent).flatMap(pools=>[...pools.flags.map(line=>line.text),...pools.late,...pools.low,...pools.middle,...pools.high])
 expect(data).toEqual(authored)
})
