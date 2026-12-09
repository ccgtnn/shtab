import { valeScenes,valeHeard } from './content/vale-arcs'
import type { CabinsFacts } from './logic'
export type Mood='calm'|'angry'|'happy'|'confused'|'sad'|'shy'
export interface Speech {mood:Mood;text:string}
export type ArcResult='warm'|'even'|'cold'
export interface ArcAnswer {text:string;score:number;requires?:string;set?:string;reply:Speech}
export interface ArcNode extends Speech {id:string;late?:Speech;done?:Speech;conditions?:readonly (Speech&{flag:string})[];answers:readonly ArcAnswer[]}
export interface ValeScene {id:string;arc:string;scene:number;title:string;trust:number;nodes:readonly ArcNode[];finals:Record<ArcResult,Speech>}
export interface ArcProgress {scene:number;node:string|null;score:number;results:ArcResult[]}
export interface ArcRoom {trust:number;arcs:Record<string,ArcProgress>;flags:string[];sceneDay:string|null}
export type ArcAction=
 | {type:'arc-start';heroId:string;sceneId:string;day:string}
 | {type:'arc-answer';heroId:string;sceneId:string;node:string;answer:number}
 | {type:'arc-next';heroId:string;sceneId:string;node:string}
export { valeScenes,valeHeard }
export const sceneFor=(id:string)=>valeScenes.find(scene=>scene.id===id)
export const progressFor=(room:ArcRoom,scene:ValeScene)=>room.arcs[scene.arc]
export function sceneAccess(room:ArcRoom,scene:ValeScene,day:string|null){
 const progress=progressFor(room,scene),active=progress?.scene===scene.scene&&progress.node!==null
 const index=valeScenes.indexOf(scene),previous=valeScenes[index-1]
 const previousResult=previous?room.arcs[previous.arc]?.results[previous.scene-1]:undefined
 const done=progress?.results[scene.scene-1]
 const ordered=!previous||previousResult==='warm'||previousResult==='even'
 const free=!Object.values(room.arcs).some(arc=>arc.node!==null)
 return {active,completed:done==='warm'||done==='even',ordered,unlocked:room.trust>=scene.trust&&ordered,
  canStart:!!day&&free&&(!room.sceneDay||room.sceneDay<day)&&room.trust>=scene.trust&&ordered&&done!=='warm'&&done!=='even'}
}
export function sceneSpeech(scene:ValeScene,progress:ArcProgress):Speech {
 const [id,variant,arg]=progress.node?.split(':')??[],node=scene.nodes.find(node=>node.id===id)??scene.nodes[0]!
 if(variant==='reply')return node.answers[Number(arg)]!.reply
 if(variant==='late'&&node.late)return node.late
 if(variant==='done'&&node.done)return node.done
 if(variant==='if')return node.conditions?.find(condition=>condition.flag===arg)??node
 return node
}
export function visibleArcAnswers(room:ArcRoom,scene:ValeScene,progress:ArcProgress){
 const node=scene.nodes.find(node=>node.id===progress.node?.split(':')[0])
 return (node?.answers??[]).map((answer,index)=>({...answer,index})).filter(answer=>!answer.requires||room.flags.includes(answer.requires))
}
export function applyArc(room:ArcRoom,action:ArcAction,facts:CabinsFacts):boolean {
 if(action.heroId!=='vale')return false
 const scene=sceneFor(action.sceneId);if(!scene)return false
 if(action.type==='arc-start'){
  if(action.day!==facts.serverDay||!sceneAccess(room,scene,facts.serverDay).canStart)return false
  const first=scene.nodes[0]!,late=facts.yesterday?.sleep_logged&&!facts.yesterday.bed_before_target,done=facts.today?.main_task_done
  const condition=first.conditions?.find(condition=>room.flags.includes(condition.flag))
  const variant=late&&first.late?'late':done&&first.done?'done':condition?'if:'+condition.flag:null
  const previous=room.arcs[scene.arc]
  room.arcs[scene.arc]={scene:scene.scene,node:first.id+(variant?':'+variant:''),score:late?-1:done?1:0,results:[...(previous?.results??[])]}
  room.sceneDay=action.day;return true
 }
 const progress=room.arcs[scene.arc]
 if(!progress||progress.scene!==scene.scene||!progress.node||progress.node!==action.node)return false
 const index=scene.nodes.findIndex(node=>node.id===progress.node?.split(':')[0]),node=scene.nodes[index]
 if(!node)return false
 if(action.type==='arc-answer'){
  if(progress.node.includes(':reply:'))return false
  const answer=node.answers[action.answer]
  if(!answer||answer.requires&&!room.flags.includes(answer.requires))return false
  progress.score+=answer.score
  if(answer.set&&!room.flags.includes(answer.set))room.flags.push(answer.set)
  progress.node=node.id+':reply:'+action.answer
 }else{
  if(!progress.node.includes(':reply:'))return false
  const next=scene.nodes[index+1]
  if(next)progress.node=next.id
  else{
   const result:ArcResult=progress.score>=3?'warm':progress.score>=0?'even':'cold'
   progress.results[scene.scene-1]=result;progress.node=null
   room.trust=Math.min(100,room.trust+(result==='warm'?4:result==='even'?2:0))
   const flag='vale_'+scene.arc+'_'+scene.scene+'_warm'
   if(result==='warm'&&!room.flags.includes(flag))room.flags.push(flag)
  }
 }
 return true
}
export function validateArcFields(room:Record<string,unknown>):boolean {
 if(!room.arcs||typeof room.arcs!=='object'||Array.isArray(room.arcs)||!Array.isArray(room.flags)||room.flags.some(flag=>typeof flag!=='string'||!/^[a-z][a-z0-9_]*$/.test(flag))||new Set(room.flags).size!==room.flags.length)return false
 let active=0
 for(const [id,raw] of Object.entries(room.arcs)){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false
  const arc=raw as ArcProgress
  if(Object.keys(arc).sort().join(',')!=='node,results,scene,score'||!Number.isSafeInteger(arc.score)||Math.abs(arc.score)>100||!Array.isArray(arc.results)||arc.results.length>3||arc.results.some(result=>!['warm','even','cold'].includes(result)))return false
  const scene=valeScenes.find(scene=>scene.arc===id&&scene.scene===arc.scene)
  if(!scene||arc.results.length<arc.scene-1||arc.results.slice(0,arc.scene-1).some(result=>result==='cold'))return false
  if(arc.node===null&&arc.results.length!==arc.scene)return false
  if(arc.node!==null){
   if(++active>1)return false
   if(arc.results.length>arc.scene||arc.results[arc.scene-1]&&arc.results[arc.scene-1]!=='cold')return false
   if(typeof arc.node!=='string')return false
   const [nodeId,variant,arg,...rest]=arc.node.split(':'),node=scene.nodes.find(node=>node.id===nodeId)
   if(!node||rest.length||variant!==undefined&&!['late','done','if','reply'].includes(variant))return false
   if(variant==='reply'&&(!/^[0-2]$/.test(arg??'')||!node.answers[Number(arg)])||variant==='if'&&!node.conditions?.some(condition=>condition.flag===arg))return false
   if((variant==='late'&&!node.late)||(variant==='done'&&!node.done)||(!['reply','if'].includes(variant??'')&&arg!==undefined))return false
  }
 }
 return true
}
