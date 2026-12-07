import { createServer } from 'vite'
import console from 'node:console'
import type { HeroStats } from '../src/core'
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'})
try{
  const {runBalance}=await server.ssrLoadModule('/idle-game/src/meta/battle.ts') as typeof import('../src/meta/battle')
  const {economyConfig}=await server.ssrLoadModule('/idle-game/src/meta/economy/config.ts') as typeof import('../src/meta/economy/config')
  const variants:Record<string,Partial<HeroStats>>[]=[
    {bronnie:{attack:1.22,hp:1.10}},
    {bronnie:{attack:1.22,hp:1.13},kaeli:{attack:1.32,hp:1.15},tea:{hp:1.10,attack:1.12}},
    {bronnie:{attack:1.30,hp:1.12},kaeli:{attack:1.32,hp:1.15},tea:{hp:1.12,attack:1.10}},
    {bronnie:{attack:1.25,hp:1.15},kaeli:{attack:1.35,hp:1.15},tea:{hp:1.05,attack:1.20},morra:{hp:.95}},
    {bronnie:{attack:1.30,hp:1.18},kaeli:{attack:1.40,hp:1.12},tea:{hp:1.12,attack:1.20}},
    {bronnie:{attack:1.18,hp:1.20},kaeli:{attack:1.30,hp:1.20},tea:{hp:1.18,attack:1.12},morra:{hp:.95}},
    {bronnie:{attack:1.30,hp:1.15},kaeli:{attack:1.35,hp:1.15},tea:{hp:1.12,attack:1.25},sirin:{attack:1.35,hp:1.08}},
    {bronnie:{attack:1.25,hp:1.20},kaeli:{attack:1.30,hp:1.20},tea:{hp:1.15,attack:1.20},morra:{defense:.95},sirin:{attack:1.25,hp:1.08}},
  ]
  const evaluate=(factors:Record<string,Partial<HeroStats>>,seeds:number[])=>{
    const config={...economyConfig,heroes:{...economyConfig.heroes,statFactors:{...economyConfig.heroes.statFactors,...factors}}}
    return seeds.map(seed=>({seed,report:runBalance(config,seed)}))
  }
  const scores=variants.map((factors,index)=>{
    const reports=evaluate(factors,[20261207,20261208,20261209])
    const margin=Math.min(...reports.flatMap(({report})=>report.rates.map(h=>Math.min(h.winRate-.30,.70-h.winRate))))
    const otherGates=reports.every(({report})=>report.solo.every(x=>x.wins===0&&x.losses===64)&&report.mirrorFinishRate>=.95)
    const bad=reports.flatMap(({seed,report})=>report.rates.filter(h=>h.winRate<.3||h.winRate>.7).map(h=>({seed,id:h.id,winRate:h.winRate})))
    console.log('PROBE '+JSON.stringify({index,factors,margin,otherGates,bad}))
    return {index,factors,margin,otherGates}
  })
  for(const candidate of scores.filter(x=>x.otherGates).sort((a,b)=>b.margin-a.margin).slice(0,3)){
    const reports=evaluate(candidate.factors,[20261210,20261211,20261212])
    const margin=Math.min(...reports.flatMap(({report})=>report.rates.map(h=>Math.min(h.winRate-.30,.70-h.winRate))))
    const otherGates=reports.every(({report})=>report.solo.every(x=>x.wins===0&&x.losses===64)&&report.mirrorFinishRate>=.95)
    console.log('VALIDATE '+JSON.stringify({index:candidate.index,margin,otherGates,bad:reports.flatMap(({seed,report})=>report.rates.filter(h=>h.winRate<.3||h.winRate>.7).map(h=>({seed,id:h.id,winRate:h.winRate})))}))
  }
}finally{await server.close()}
