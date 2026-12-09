import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
import { applyCabins,initialCabins,relationship,trustData,emptyRelationship,upgradeCabins,validateTrustData,sceneAccess,sceneSpeech,visibleArcAnswers,valeScenes,valeHeard,dayFromNumber,dayNumber,peekWindows,type CabinsState,type CabinsFacts,type ArcAction } from './logic'
const facts=(day='2026-12-09'):CabinsFacts=>({serverDay:day,nowMs:0,ownedHeroes:['vale'],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}})
const state=(trust=0)=>{const s=initialCabins();trustData(s).heroes.vale={...emptyRelationship(),trust};return s}
function run(s:CabinsState,action:ArcAction,f=facts()){
 const before=JSON.stringify(s),out=applyCabins(s,action,f)
 expect(JSON.stringify(s)).toBe(before)
 if(!out)throw Error('Rejected '+JSON.stringify(action))
 expect(out.balances).toEqual(f.balances)
 expect(validateTrustData(out.state.data)).toBe(true)
 return out.state
}
const start=(s=state(),id='1.1',f=facts())=>run(s,{type:'arc-start',heroId:'vale',sceneId:id,day:f.serverDay!},f)
function finish(s:CabinsState,id='1.1',choices=[1,1,0,0],f=facts()){
 const scene=valeScenes.find(scene=>scene.id===id)!
 for(const answer of choices){
  let progress=relationship(s,'vale').arcs[scene.arc]!
  s=run(s,{type:'arc-answer',heroId:'vale',sceneId:id,node:progress.node!,answer},f)
  progress=relationship(s,'vale').arcs[scene.arc]!
  s=run(s,{type:'arc-next',heroId:'vale',sceneId:id,node:progress.node!},f)
 }
 return s
}
it('content has nine reachable scenes, three answers/replies per node, nine clues and only defined flags',()=>{
 expect(valeScenes).toHaveLength(9);expect(valeHeard).toHaveLength(9)
 const flags=new Set<string>(valeHeard.map(clue=>clue.flag))
 for(const scene of valeScenes){flags.add('vale_'+scene.arc+'_'+scene.scene+'_warm');for(const node of scene.nodes)for(const answer of node.answers)if(answer.set)flags.add(answer.set)}
 for(const scene of valeScenes){
  expect(scene.nodes.map(node=>node.id)).toEqual(['n1','n2','n3','n4'])
  expect(scene.title.trim()).not.toBe('')
  for(const node of scene.nodes){
   expect(node.answers).toHaveLength(3);expect(node.text.trim()).not.toBe('')
   for(const condition of node.conditions??[])expect(flags.has(condition.flag)).toBe(true)
   for(const answer of node.answers){expect(answer.text.trim()).not.toBe('');expect(answer.reply.text.trim()).not.toBe('');if(answer.requires)expect(flags.has(answer.requires)).toBe(true)}
  }
  expect(Object.values(scene.finals).every(final=>final.text.trim())).toBe(true)
 }
})
it('scene 1.1 is identical to its source character for character',()=>{
 const file=readFileSync('idle-game-cabins/content-src/vale-story.md','utf8')
 const original=file.slice(file.indexOf('### 1.1'),file.indexOf('### 1.2'))
 const scene=valeScenes[0]!
 let rendered=`### ${scene.id} «${scene.title}» · доверие ${scene.trust}\n\n`
 for(const node of scene.nodes){
  rendered+=`${node.id} ${node.mood}: «${node.text}»\n`
  for(const key of ['late','done'] as const)if(node[key])rendered+=`  ${key} → ${node[key].mood}: «${node[key].text}»\n`
  for(const answer of node.answers){
   const text=answer.text.startsWith('(')?answer.text:`«${answer.text}»`,score=answer.score>0?'+'+answer.score:answer.score<0?'−'+Math.abs(answer.score):'0'
   rendered+=`- ${answer.requires?'🎧 '+answer.requires+' ':''}${text} · ${score}${answer.set?' · set '+answer.set:''} → ${answer.reply.mood}: «${answer.reply.text}»\n`
  }
  rendered+='\n'
 }
 rendered+='Финалы:\n'
 for(const [key,label] of [['warm','тёплый'],['even','ровный'],['cold','холодный']] as const)rendered+=`- ${label} ${scene.finals[key].mood}: «${scene.finals[key].text}»\n`
 expect(rendered+'\n').toBe(original)
})
it('gates all thresholds and the order across arc boundaries',()=>{
 const s=state(100),room=relationship(s,'vale')
 for(const [index,scene] of valeScenes.entries()){
  expect(sceneAccess(room,scene,'2026-12-09').ordered).toBe(index===0)
  if(index){const previous=valeScenes[index-1]!;room.arcs[previous.arc]={scene:previous.scene,node:null,score:0,results:Array.from({length:previous.scene},()=> 'even' as const)}}
  room.trust=scene.trust-1;expect(sceneAccess(room,scene,'2026-12-09').unlocked).toBe(false)
  room.trust=scene.trust;expect(sceneAccess(room,scene,'2026-12-09').unlocked).toBe(true)
 }
})
it('allows one new scene per server day; pauses and continues the exact node/score without a limit',()=>{
 let s=start(state(100)),p=relationship(s,'vale').arcs['1']!
 s=run(s,{type:'arc-answer',heroId:'vale',sceneId:'1.1',node:p.node!,answer:1})
 p=relationship(s,'vale').arcs['1']!
 expect(p).toMatchObject({node:'n1:reply:1',score:1})
 const restored=upgradeCabins(JSON.parse(JSON.stringify(s)))
 expect(relationship(restored,'vale').arcs['1']).toEqual(p)
 const nextFacts=facts('2026-12-10')
 s=run(restored,{type:'arc-next',heroId:'vale',sceneId:'1.1',node:p.node!},nextFacts)
 expect(relationship(s,'vale').arcs['1']).toMatchObject({node:'n2',score:1})
 s=finish(s,'1.1',[1,0,0],nextFacts)
 s=start(s,'1.2',nextFacts)
 expect(sceneAccess(relationship(s,'vale'),valeScenes[2]!,nextFacts.serverDay).canStart).toBe(false)
 expect(applyCabins(s,{type:'arc-start',heroId:'vale',sceneId:'1.3',day:nextFacts.serverDay},nextFacts)).toBeNull()
})
it('day moods are frozen at start: late beats done/if, done beats if, if beats default',()=>{
 const scene=valeScenes[1]!,base=state(10),room=relationship(base,'vale')
 room.arcs['1']={scene:1,node:null,score:0,results:['even']};room.flags=['vale_milk_brought']
 const today={day:'2026-12-09',sleep_logged:false,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true}
 for(const [f,variant,score] of [[{...facts(),today,yesterday:{...today,day:'2026-12-08',sleep_logged:true}},'late',-1],[{...facts(),today},'done',1],[facts(),'if:vale_milk_brought',0]] as const){
  const s=start(base,'1.2',f),progress=relationship(s,'vale').arcs['1']!
  expect(progress.node).toBe('n1:'+variant);expect(progress.score).toBe(score)
  expect(sceneSpeech(scene,progress).text).toBe(variant==='late'?scene.nodes[0]!.late!.text:variant==='done'?scene.nodes[0]!.done!.text:scene.nodes[0]!.conditions![0]!.text)
 }
 expect(relationship(start(),'vale').arcs['1']?.node).toBe('n1')
})
it('hides and rejects the headphone answer without its flag; sets flags only on accepted choices',()=>{
 let s=start(),p=relationship(s,'vale').arcs['1']!
 s=run(s,{type:'arc-answer',heroId:'vale',sceneId:'1.1',node:p.node!,answer:0});p=relationship(s,'vale').arcs['1']!
 s=run(s,{type:'arc-next',heroId:'vale',sceneId:'1.1',node:p.node!});p=relationship(s,'vale').arcs['1']!
 expect(visibleArcAnswers(relationship(s,'vale'),valeScenes[0]!,p)).toHaveLength(2)
 expect(applyCabins(s,{type:'arc-answer',heroId:'vale',sceneId:'1.1',node:'n2',answer:0},facts())).toBeNull()
 relationship(s,'vale').flags.push('vale_heard_milk')
 expect(visibleArcAnswers(relationship(s,'vale'),valeScenes[0]!,p)).toHaveLength(3)
 s=run(s,{type:'arc-answer',heroId:'vale',sceneId:'1.1',node:'n2',answer:0})
 expect(relationship(s,'vale').flags).toContain('vale_milk_secret')
})
it.each([[[1,1,0,0],'warm',4],[[0,1,1,1],'even',2],[[2,2,1,1],'cold',0]] as const)('awards the %s result once and preserves permanent flags',(choices,result,reward)=>{
 const s=finish(start(),'1.1',[...choices]),room=relationship(s,'vale')
 expect(room.trust).toBe(reward);expect(room.arcs['1']?.results).toEqual([result])
 expect(room.flags.includes('vale_1_1_warm')).toBe(result==='warm')
 expect(applyCabins(s,{type:'arc-next',heroId:'vale',sceneId:'1.1',node:'n4:reply:1'},facts())).toBeNull()
 if(result==='cold'){
  expect(sceneAccess(room,valeScenes[0]!,facts().serverDay).canStart).toBe(false)
  const retry=start(s,'1.1',facts('2026-12-10'))
  expect(relationship(retry,'vale').arcs['1']).toMatchObject({node:'n1',score:0})
 }
})
it('migrates v4 on a copy without losing clues, trust or holiday progress',()=>{
 const old={version:4,data:{heroes:{vale:{trust:40,comfort:2,topics:[0],failedTopics:{},chapters:[0],clues:[0,1],peekDay:'2026-12-08'}},completed:[],requestAnchor:null,nyGifts:{'2026':['vale']},nyScenes:{'2026':['vale']}}},before=JSON.stringify(old)
 const out=upgradeCabins(old)
 expect(out.version).toBe(5);expect(relationship(out,'vale')).toEqual({...old.data.heroes.vale,arcs:{},flags:[],sceneDay:null})
 expect(trustData(out).nyGifts).toEqual(old.data.nyGifts);expect(trustData(out).nyScenes).toEqual(old.data.nyScenes)
 expect(JSON.stringify(old)).toBe(before)
})
it('hears the nine authored lines in order once per day, without awarding trust',()=>{
 let s=state()
 for(let index=0;index<9;index++){
  const day=dayFromNumber(dayNumber('2026-12-09')+index),f=facts(day);f.nowMs=peekWindows(day,['vale'])[0]!.startMs
  const action={type:'peek',day,heroId:'vale'},out=applyCabins(s,action,f)!
  expect(out).not.toBeNull();s=out.state
  expect(relationship(s,'vale').flags).toEqual(valeHeard.slice(0,index+1).map(clue=>clue.flag))
  expect(relationship(s,'vale').trust).toBe(0);expect(applyCabins(s,action,f)).toBeNull()
 }
})

it('generated content reproduces every authored line, score and flag in the source',()=>{
 expect(()=>execFileSync('python3',['idle-game-cabins/tools/compile-vale-content.py','--check'])).not.toThrow()
})

it('starts a scene without late/done variants on a late day using its ordinary speech',()=>{
 const today={day:'2026-12-09',sleep_logged:true,bed_before_target:false,workout_done:false,workout_is_pr:false,habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0,main_task_done:true}
 const scene=valeScenes[0]!
 const first=scene.nodes[0]!,{late,done}=first
 delete first.late;delete first.done
 try{
  const out=start(state(),scene.id,{...facts(),today,yesterday:{...today,day:'2026-12-08'}})
  const progress=relationship(out,'vale').arcs[scene.arc]!
  expect(progress.node).toBe(first.id);expect(progress.score).toBe(-1)
  expect(sceneSpeech(scene,progress)).toEqual(first)
 }finally{Object.assign(first,{late,done})}
})
it('rejects a missing reply answer, simultaneous active arcs and arcs for another heroine',()=>{
 const s=state(),room=relationship(s,'vale'),scene=valeScenes[0]!
 room.arcs['1']={scene:1,node:'n1:reply:2',score:0,results:[]}
 const answers=scene.nodes[0]!.answers as import('./arcs').ArcAnswer[],last=answers.pop()!
 try{expect(validateTrustData(s.data)).toBe(false)}finally{answers.push(last)}
 expect(validateTrustData(s.data)).toBe(true)
 room.arcs['2']={scene:1,node:'n1',score:0,results:[]}
 expect(validateTrustData(s.data)).toBe(false)
 delete room.arcs['2']
 const data=trustData(s);delete data.heroes.vale
 for(const id of ['echo','constructor']){
  data.heroes[id]=room;expect(validateTrustData(data)).toBe(false);delete data.heroes[id]
 }
})
