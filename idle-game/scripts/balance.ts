// Run from repository root: node --experimental-strip-types idle-game/scripts/balance.ts
// Vite resolves the same TS module graph as Vitest; no browser or listening port.
import { createServer } from 'vite'
import console from 'node:console'
import process from 'node:process'
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'})
try{
  const {runBalance}=await server.ssrLoadModule('/idle-game/src/meta/battle.ts') as typeof import('../src/meta/battle')
  const report=runBalance()
  console.table(report.rates.map(r=>({...r,winRate:(100*r.winRate).toFixed(1)+'%'})))
  console.table(report.solo)
  console.log('Mirrors finished:',report.mirrorFinished+'/'+report.mirrorMatches,'Random timeouts:',report.randomTimeouts)
  if(report.solo.some(x=>x.wins>0||x.timeouts>0)||report.rates.some(x=>x.winRate>.70||x.winRate<.30)||report.mirrorFinishRate<.95)process.exitCode=1
}finally{await server.close()}
