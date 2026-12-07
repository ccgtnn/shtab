// Node 22, repository root; Vite loads the production graph without a browser.
import { createServer } from 'vite'
import console from 'node:console'
import process from 'node:process'
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'})
try{
 const {runProgression,summarize,representative,powerBudget,SEEDS}=await server.ssrLoadModule('/idle-game/tools/progression-model.ts') as typeof import('./progression-model')
 const variant=process.argv[2]??'current',days=Number(process.argv[3]??730),count=Number(process.argv[4]??20),waves=process.argv[5]!=='fixed'
 if(!Number.isInteger(days)||days<1||days>730||!Number.isInteger(count)||count<1||count>20)throw Error('Usage: npm run sim:progression -- [variant] [days 1..730] [seeds 1..20] [waves|fixed] [full|none|login]')
 const features=process.argv[6] as 'full'|'none'|'login'|undefined
 if(features&&!['full','none','login'].includes(features))throw Error('Features: full|none|login')
 const towerHours=process.argv[7]===undefined?undefined:Number(process.argv[7])
 if(towerHours!==undefined&&(!Number.isFinite(towerHours)||towerHours<0))throw Error('Tower hours must be finite and nonnegative')
 const runs=SEEDS.slice(0,count).map(seed=>{
  const run=runProgression(variant,seed,days,waves,features,undefined,towerHours)
  console.error(`Seed ${seed}/${count} · ${(run.elapsedMs/1000).toFixed(1)} с · глава ${run.checkpoints.at(-1)?.chapter}`)
  return run
 })
 if(runs.some(r=>r.truncated))throw Error('Stage safety limit reached; results incomplete')
 const summary=summarize(runs)
 console.log('SUMMARY_JSON:'+JSON.stringify({variant,days,waves,features: runs[0]!.mode,...summary}))
 console.table(summary.points.map(({day,p10,median,p90,power,gear,resonance,balances})=>({
  day,p10,median,p90,power,gearPower:gear.gearPower,resonancePower:resonance.power,
  resonance:resonance.level,cap:resonance.cap,equipXp:gear.equipXp,credits:balances.credits?.median,essence:balances.essence?.median,
 })))
 if(days===730){
  const median=representative(runs,.5),p10=representative(runs,.1)
  const budget=powerBudget(runs,variant)
  console.log('DETAIL_JSON:'+JSON.stringify({median,p10,budget}))
  console.table(budget)
  for(const r of runs)console.log('GEAR_WALLS_JSON:'+JSON.stringify({seed:r.seed,walls:r.walls,earlyMaxWall:r.earlyMaxWall,lateMaxWall:r.lateMaxWall,maxWall:r.maxWall}))
 }
}finally{await server.close()}
