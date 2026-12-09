<script setup lang="ts">
import { computed,ref } from 'vue'
import { treeLevels,treeYear,treeFor,treeAvailable,type SaveState,type Command } from '../meta'
import type { GameFeed } from '../infra'
import ScreenHeader from './ScreenHeader.vue'
import { artUrl } from './ship/layout'
const props=defineProps<{state:SaveState;feed:GameFeed|null;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
defineEmits<{back:[]}>()
const serverDay=computed(()=>props.feed?.today.day??null)
const tree=computed(()=>treeFor(props.state.events,serverDay.value))
const next=computed(()=>treeLevels[tree.value?.level??0]?.lights??600)
const facts=computed(()=>({serverDay:serverDay.value,today:props.feed?.today??null,yesterday:props.feed?.yesterday??null}))
const available=computed(()=>[props.feed?.today.day,props.feed?.yesterday.day].filter((day):day is string=>!!day&&!!treeAvailable(props.state.events,day,facts.value)))
// Positions are percentages of the uncropped 9:16 background.
const ornaments=[[50,27],[43,38],[57,38],[39,49],[50,50],[61,49],[31,64],[44,65],[57,64],[69,65]]
const backgroundFailed=ref(false),working=ref(false),notice=ref(''),breakdown=ref<string[]>([])
async function light(){
 if(props.busy||working.value)return
 working.value=true;notice.value='';breakdown.value=[]
 const details:string[]=[]
 let added=0
 try{
  for(const day of [...available.value]){
   const claim=treeAvailable(props.state.events,day,facts.value)
   if(!claim)continue
   if(await props.dispatch({type:'tree-light',day})){
    added+=claim.delta
    const sources=claim.breakdown.filter(part=>part.lights>0).map(part=>part.label+' +'+part.lights).join(' · ')
    details.push(day.slice(8)+'.'+day.slice(5,7)+' · всего за день '+claim.total+' огоньков. '+sources)
   }
  }
  notice.value=added?'Добавлено '+added+' огоньков':'Огоньки сейчас недоступны'
  breakdown.value=details
 }finally{working.value=false}
}
const rewardName=(id:string)=>({'ticket':'Билет','capsule-24':'Капсула 24 ч','gear-box-epic':'Эпический ящик','gear-box-legendary':'Легендарный ящик'} as Record<string,string>)[id]
const rewardIcon=(id:string)=>id==='ticket'?'item-ticket':id==='capsule-24'?'item-capsule':'nav-chest'
</script>
<template>
 <section class="tree-screen">
  <ScreenHeader title="Ёлка корабля" @back="$emit('back')" />
  <template v-if="tree&&treeYear(serverDay)">
   <div class="tree-stage" :aria-label="'Ёлка, уровень '+tree.level">
    <img v-if="!backgroundFailed" class="tree-background" :src="artUrl('event-tree')" alt="" @error="backgroundFailed=true">
    <div v-if="backgroundFailed" class="tree-crown" aria-hidden="true" />
    <span v-if="tree.level===10" class="tree-star" aria-label="Звезда">⭐</span>
    <span v-for="(position,index) in ornaments" :key="index" class="tree-ornament" :class="{lit:tree.level>index}" :style="{left:position[0]+'%',top:position[1]+'%'}" :aria-label="'Уровень '+(index+1)+(tree.level>index?' достигнут':'')" />
   </div>
   <p class="tree-progress-label">{{ tree.lights }} / {{ next }} огоньков{{ tree.level===10?' · Звезда зажжена':'' }}</p>
   <progress :value="Math.min(tree.lights,next)" :max="next" aria-label="Огоньки до следующего уровня" />
   <button v-if="available.length" class="ship-button tree-light" :disabled="busy||working" @click="light">Зажечь огоньки</button>
   <p v-if="serverDay?.slice(5,7)==='01'" class="ship-small">Ёлка сохраняет огоньки декабря до 14 января.</p>
   <p v-if="notice" role="status">{{ notice }}</p><p v-for="line in breakdown" :key="line" class="tree-breakdown">{{ line }}</p>
   <ol class="tree-levels">
    <li v-for="(level,index) in treeLevels" :key="level.lights" :class="{achieved:tree.level>index}">
     <span><strong>{{ index+1 }} уровень</strong><small>{{ level.lights }} огоньков</small></span>
     <span class="tree-rewards"><span v-if="level.crystals"><img :src="artUrl('cur-crystals')" alt="Алмазы" width="24" height="24">{{ level.crystals }}</span><span v-for="(count,id) in level.items" :key="id"><img :src="artUrl(rewardIcon(id))" :alt="id==='ticket'?'Билет':id==='capsule-24'?'Капсула 24 часа':id==='gear-box-epic'?'Эпический ящик':'Легендарный ящик'" width="24" height="24"><small>{{ rewardName(id) }} ×{{ count }}</small></span><span v-if="index===9" aria-label="Звезда">⭐</span><span v-if="tree.level>index" aria-label="Получено">✓</span></span>
    </li>
   </ol>
  </template>
  <p v-else>Ёлка открыта с 18 декабря по 14 января. Дождитесь серверного дня.</p>
 </section>
</template>
<style scoped>
.tree-screen{display:grid;gap:12px;min-width:0;max-width:430px;margin:auto}.tree-stage{aspect-ratio:9/16;position:relative;overflow:hidden;border-radius:18px;background:radial-gradient(ellipse at bottom,#203c3d,#101725 75%)}.tree-background{width:100%;height:100%;object-fit:contain}.tree-crown{position:absolute;inset:18% 17% 28%;background:linear-gradient(#386c52,#193e36);clip-path:polygon(50% 0,70% 30%,62% 30%,85% 60%,74% 60%,100% 100%,0 100%,26% 60%,15% 60%,38% 30%,30% 30%)}.tree-ornament{position:absolute;width:clamp(14px,4.8vw,20px);height:clamp(14px,4.8vw,20px);transform:translate(-50%,-50%);border-radius:50%;border:2px solid #b99c68;background:#364147}.tree-ornament.lit{background:#f3c967;box-shadow:0 0 12px 4px #ffd67799}.tree-star{position:absolute;left:50%;top:18.3%;transform:translate(-50%,-50%);font-size:30px;filter:drop-shadow(0 0 10px #f8df8e)}.tree-progress-label{margin:0;text-align:center}.tree-screen progress{width:100%;height:16px;accent-color:#eac776}.tree-light{min-height:44px}.tree-levels{padding:0;margin:0;list-style:none;display:grid;gap:6px}.tree-levels li{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:56px;padding:8px;border:1px solid #526273;border-radius:10px;background:#111d2b}.tree-levels li.achieved{border-color:#c1ab61}.tree-levels small{display:block;color:#b9c8da}.tree-rewards,.tree-rewards>span{display:flex;align-items:center;gap:5px}.tree-rewards{flex-wrap:wrap;justify-content:flex-end}.tree-rewards img{object-fit:contain}.tree-breakdown{font-size:.9rem;line-height:1.5;margin:0}
</style>
