// Node 22, repository root. Vite resolves the production TS graph without a browser.
import { createServer } from 'vite'
import console from 'node:console'
import process from 'node:process'
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'})
try{
  const {runProgression}=await server.ssrLoadModule('/idle-game/tools/progression-model.ts') as typeof import('./progression-model')
  const variant=process.argv[2]??'current',seed=Number(process.argv[3]??42)
  const result=runProgression(variant,seed)
  console.log('PROGRESSION_JSON:'+JSON.stringify(result))
  console.table(result.checkpoints)
  console.table(result.walls)
}finally{await server.close()}
