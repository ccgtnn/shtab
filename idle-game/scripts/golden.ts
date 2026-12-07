// Compare this report with the original main revision; no browser is opened.
import { createServer } from 'vite'
import { createHash } from 'node:crypto'
import console from 'node:console'
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'})
try{
  const {battleUnit}=await server.ssrLoadModule('/idle-game/src/meta/battle.ts') as typeof import('../src/meta/battle')
  const {simulateBattle}=await server.ssrLoadModule('/idle-game/src/engines/battle/index.ts') as typeof import('../src/engines/battle')
  const fixtures=[
    {seed:17,a:['seira','vale','lyra','mia','nox'],b:['gretta','echo','selena','tara','airi']},
    {seed:42,a:['gretta','echo','pix','runa','airi'],b:['seira','vale','lyra','nox','selena']},
    {seed:20261207,a:['seira','echo','mia','tara','runa'],b:['gretta','vale','lyra','pix','nox']},
  ]
  const report=fixtures.map(({seed,a,b})=>{
    const result=simulateBattle({units:a.map((id,i)=>battleUnit(id,30,1,'A-'+i))},{units:b.map((id,i)=>battleUnit(id,30,1,'B-'+i))},seed)
    return {seed,winner:result.winner,durationMs:result.durationMs,sha256:createHash('sha256').update(JSON.stringify(result.events)).digest('hex')}
  })
  console.log('GOLDEN '+JSON.stringify(report))
}finally{await server.close()}
