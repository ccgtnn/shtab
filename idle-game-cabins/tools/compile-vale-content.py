from pathlib import Path
import re,json,sys
p=Path(__file__).resolve().parents[1];raw=(p/'content-src/vale-story.md').read_text()
scenes=[];scene=None;node=None;heard=[]
for line in raw.splitlines():
 m=re.match(r'(\d+)\. `(vale_heard_\w+)` — «(.*)»$',line)
 if m: heard.append({'flag':m[2],'text':m[3]});continue
 m=re.match(r'### (\d)\.(\d) «(.*)» · доверие (\d+)',line)
 if m:
  scene={'id':m[1]+'.'+m[2],'arc':m[1],'scene':int(m[2]),'title':m[3],'trust':int(m[4]),'nodes':[],'finals':{}};scenes.append(scene);node=None;continue
 if line.startswith('## Реплики перед боем'):break
 if scene is None:continue
 m=re.match(r'n(\d+) (\w+): «(.*)»$',line)
 if m:node={'id':'n'+m[1],'mood':m[2],'text':m[3],'answers':[]};scene['nodes'].append(node);continue
 m=re.match(r'  (late|done|if \w+) → (\w+): «(.*)»$',line)
 if m:
  key=m[1]
  if key.startswith('if '):node.setdefault('conditions',[]).append({'flag':key[3:],'mood':m[2],'text':m[3]})
  else:node[key]={'mood':m[2],'text':m[3]}
  continue
 m=re.match(r'- (тёплый|ровный|холодный) (\w+): «(.*)»$',line)
 if m:scene['finals'][{'тёплый':'warm','ровный':'even','холодный':'cold'}[m[1]]]={'mood':m[2],'text':m[3]};continue
 if line.startswith('- ') and ' → ' in line:
  left,right=line[2:].split(' → ',1);reply=re.fullmatch(r'(\w+): «(.*)»',right);assert reply,line
  text,*meta=left.split(' · ');answer={}
  if text.startswith('🎧 '):_,flag,text=text.split(' ',2);answer['requires']=flag
  answer['text']=text[1:-1] if text.startswith('«') else text
  answer['score']=int(meta[0].replace('−','-'))
  if len(meta)>1:assert meta[1].startswith('set ');answer['set']=meta[1][4:]
  answer['reply']={'mood':reply[1],'text':reply[2]};node['answers'].append(answer)
assert len(scenes)==9 and len(heard)==9
for scene in scenes:
 assert len(scene['finals'])==3
 for node in scene['nodes']:assert len(node['answers'])==3,node
out="// Generated from content-src/vale-story.md. Do not edit narrative text here.\nimport type { ValeScene } from '../arcs'\nexport const valeScenes:readonly ValeScene[]="+json.dumps(scenes,ensure_ascii=False,indent=2)+"\nexport const valeHeard="+json.dumps(heard,ensure_ascii=False,indent=2)+" as const\n"
outputs={p/'src/content/vale-arcs.ts':out}
barks={};hero=None;pool=None
for line in raw.split('## Реплики перед боем',1)[1].splitlines():
 if line=='### Вейл':hero='vale';barks[hero]={'flags':[],'late':[],'low':[],'middle':[],'high':[]};continue
 if line=='### Эхо':hero='echo';barks[hero]={'flags':[],'late':[],'low':[],'middle':[],'high':[]};continue
 if line.startswith('Флаговые'):pool='flags';continue
 if line.startswith('Поздний отбой:'):pool='late';continue
 if line.startswith('Доверие 10'):pool='low';continue
 if line.startswith('Доверие 40'):pool='middle';continue
 if line.startswith('Доверие 75'):pool='high';continue
 m=re.fullmatch(r'- `([a-z0-9_]+)` — «(.*)»',line)
 if m:barks[hero][pool].append({'flag':m[1],'text':m[2]});continue
 m=re.fullmatch(r'- «(.*)»',line)
 if m:barks[hero][pool].append(m[1])
outputs[p/'src/content/battle-barks.ts']="// Generated from content-src/vale-story.md. Do not edit narrative text here.\nimport type { BattleBarkPools } from '../battle-barks'\nexport const battleBarkContent:Readonly<Record<string,BattleBarkPools>>="+json.dumps(barks,ensure_ascii=False,indent=2)+"\n"
for target,contents in outputs.items():
 if '--check' in sys.argv:
  assert target.read_text()==contents, 'Generated Vale content differs from the source'
 else:
  target.write_text(contents)
