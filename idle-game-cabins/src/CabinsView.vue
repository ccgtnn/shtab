<script setup lang="ts">
import { computed,nextTick,onBeforeUnmount,ref,watch } from 'vue'
import { newYearGiftAvailable,newYearSceneAvailable,activeEvents,requestFor,relationship,newChapters,peekFor,type CabinHero,type EveningPhase,type CabinsState,type CabinsFacts } from './logic'
import ScreenHeader from './ScreenHeader.vue'
import TrustInteraction from './TrustInteraction.vue'
import CabinRoom from './CabinRoom.vue'
const props=defineProps<{cabins:CabinsState;heroes:readonly CabinHero[];artUrl:(id:string)=>string;phase:EveningPhase;nightDay:string;busy:boolean;facts?:CabinsFacts;dispatch:(action:unknown)=>unknown}>()
defineEmits<{back:[]}>()
const facts=computed<CabinsFacts>(()=>props.facts??{serverDay:null,nowMs:0,ownedHeroes:props.heroes.filter(h=>h.owned).map(h=>h.id),today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}})
const events=computed(()=>props.phase==='sleep'?[]:activeEvents(props.cabins,facts.value))
const request=computed(()=>requestFor(props.cabins,facts.value))
const requestHero=computed(()=>props.heroes.find(h=>h.id===request.value?.heroId))
const requestWorking=ref(false)
async function claimRequest(){
 if(!request.value?.ready||props.busy||requestWorking.value)return
 requestWorking.value=true
 try{if(await props.dispatch({type:'request',day:request.value.day,heroId:request.value.heroId})===false)notice.value='Сейчас это недоступно'}finally{requestWorking.value=false}
}
function badge(id:string){
 if(newYearGiftAvailable(props.cabins,facts.value,id))return {icon:'🎁',points:'',label:'Подарок тебе'}
 if(newYearSceneAvailable(props.cabins,facts.value,id))return {icon:'🎄',points:'+5',label:'Новогодняя сценка'}
 if(newChapters(props.cabins,id).length)return {icon:'📖',points:'',label:'Новая глава'}
 if(events.value.some(e=>e.heroId===id&&e.kind==='dialogue'))return {icon:'💬',points:'+2',label:'Разговор, +2 доверия'}
 if(events.value.some(e=>e.heroId===id&&e.kind==='gift'))return {icon:'🎁',points:'+3',label:'Подарок, +3 доверия'}
 if(request.value?.heroId===id&&request.value.ready)return {icon:'🙏',points:'+5',label:'Просьба, +5 доверия'}
 return null
}
const factions=[{id:'aurora',name:'Аврора',color:'#edca77'},{id:'abyss',name:'Бездна',color:'#b5a0e8'},{id:'forge',name:'Кузня',color:'#e5a276'},{id:'nebula',name:'Туманность',color:'#89cbdc'}] as const
const rarityRank={SSR:0,SR:1,R:2}
const catalog=computed(()=>props.heroes)
const has=(id:string)=>props.heroes.some(hero=>hero.id===id&&hero.owned)
const owned=computed(()=>catalog.value.filter(hero=>has(hero.id)).length)
const decks=computed(()=>factions.map(faction=>({...faction,heroes:catalog.value.filter(hero=>hero.faction===faction.id).sort((a,b)=>Number(has(b.id))-Number(has(a.id))||rarityRank[a.rarity]-rarityRank[b.rarity]||a.name.localeCompare(b.name,'ru'))})))
const selected=ref<string|null>(null),opening=ref<string|null>(null),notice=ref('')
const listening=ref<{heroId:string;peek:number}|null>(null),listenWorking=ref(false)
async function listen(id:string){
 const peek=peekFor(props.cabins,facts.value,id)
 if(!peek?.available||props.busy||listenWorking.value||opening.value)return
 listenWorking.value=true;notice.value=''
 try{
  if(await props.dispatch({type:'peek',day:facts.value.serverDay,heroId:id})===false)notice.value='Подслушать сейчас нельзя'
  else listening.value={heroId:id,peek:peek.clueIndex}
 }finally{listenWorking.value=false}
}
watch(()=>props.phase,phase=>{if(phase==='sleep')listening.value=null})
const active=computed(()=>catalog.value.find(hero=>hero.id===selected.value&&has(hero.id)))
let timer:ReturnType<typeof globalThis.setTimeout>|undefined,scrollTop=0
function enter(id:string){
 if(opening.value)return
 if(!has(id)){notice.value='Каюта ждёт хозяйку';return}
 notice.value='';scrollTop=globalThis.scrollY
 const show=()=>{selected.value=id;opening.value=null;globalThis.scrollTo(0,0)}
 if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){show();return}
 opening.value=id;timer=globalThis.setTimeout(show,400)
}
async function leave(){selected.value=null;await nextTick();globalThis.scrollTo(0,scrollTop)}
watch(()=>props.heroes,()=>{
 if(selected.value&&!has(selected.value))void leave()
 if(listening.value&&!has(listening.value.heroId))listening.value=null
})
onBeforeUnmount(()=>globalThis.clearTimeout(timer))
</script>
<template>
 <CabinRoom v-if="active" :key="active.id" :hero="active" :heroes="heroes" :phase="phase" :night-day="nightDay" :art-url="artUrl" :cabins="cabins" :facts="facts" :busy="busy" :dispatch="dispatch" @back="leave" />
 <section v-show="!active" class="cabins-view">
  <ScreenHeader title="Каюты" :subtitle="owned+'/'+catalog.length+' получено'" @back="$emit('back')" />
  <h2 class="activity-count">{{ events.length?'Сейчас тебя зовут '+new Set(events.map(e=>e.heroId)).size:'На корабле тихо' }}</h2>
  <section v-if="request" class="request-card"><h3>Просьба · {{ requestHero?.name }}</h3><p>{{ request.text }}</p><small>До конца {{ request.endDay.split('-').reverse().join('.') }} · +5 доверия</small><button v-if="request.ready" class="request-button" :disabled="busy||requestWorking" @click="claimRequest" aria-label="Просьба, +5 доверия">🙏 <small>+5</small></button></section>
  <p class="cabin-notice" role="status" aria-live="polite">{{ notice||'У каждого члена экипажа есть свой уголок.' }}</p>
  <section v-for="deck in decks" :key="deck.id" class="cabin-deck" :style="{'--deck-color':deck.color}" :aria-label="deck.name">
   <header><img :src="artUrl('faction-'+deck.id)" alt="" width="36" height="36"><h3>{{ deck.name }}</h3><span>{{ deck.heroes.filter(hero=>has(hero.id)).length }}/{{ deck.heroes.length }}</span></header>
   <div class="cabin-doors">
    <div v-for="hero in deck.heroes" :key="hero.id" class="cabin-door-slot">
    <button type="button" class="cabin-door" :class="{empty:!has(hero.id),opening:opening===hero.id}" :data-hero="hero.id" :aria-label="has(hero.id)?'Каюта · '+hero.name:'Пустая каюта · '+hero.name" :disabled="!!opening" @click="enter(hero.id)">
     <i class="door-leaf left" aria-hidden="true" /><i class="door-leaf right" aria-hidden="true" />
     <span class="door-person"><span class="cabin-porthole"><img v-if="has(hero.id)" :src="artUrl('hero-'+hero.id+'-face')" alt="" width="52" height="52" loading="lazy"></span><span class="cabin-light" /><strong>{{ has(hero.id)?hero.name:'Пусто' }}</strong><span v-if="has(hero.id)" class="door-trust" aria-hidden="true"><i :style="{width:relationship(cabins,hero.id).trust+'%'}" /></span><span v-if="has(hero.id)&&badge(hero.id)" class="door-badge" :aria-label="badge(hero.id)!.label">{{ badge(hero.id)!.icon }} <small>{{ badge(hero.id)!.points }}</small></span></span>
    </button>
    <button v-if="has(hero.id)&&peekFor(cabins,facts,hero.id)?.available" class="door-listen" type="button" aria-label="Подслушать" :disabled="busy||listenWorking||!!opening" @click.stop="listen(hero.id)">👂</button>
    </div>
   </div>
  </section>
 </section>
 <TrustInteraction v-if="listening" :key="listening.heroId" :state="cabins" :heroes="heroes" :owned-heroes="facts.ownedHeroes" :hero-id="listening.heroId" :peek="listening.peek" :trust="relationship(cabins,listening.heroId).trust" :art-url="artUrl" :day="facts.serverDay??nightDay" :busy="busy" :dispatch="dispatch" @close="listening=null" />
</template>
<style scoped>
.activity-count{font-size:18px;margin:0}.request-card{display:grid;gap:8px;background:#1c3048;border:1px solid #5986ac;border-radius:16px;padding:14px}.request-card h3,.request-card p{margin:0}.request-card small{color:#bdcee0}.request-button{min-height:44px;background:#355f82;color:#fff;border:1px solid #8dc5f2;border-radius:10px;font:inherit}.door-trust{height:3px;width:72%;background:#36475b;border-radius:2px;overflow:hidden}.door-trust i{display:block;height:100%;background:#6eb8f5}.door-badge{position:absolute;bottom:0;right:0;display:flex;align-items:center;justify-content:center;gap:4px;min-height:44px;min-width:44px;font-size:20px;color:#afcff6}.door-badge small{font-size:10px}
.cabins-view {display:grid;gap:16px;min-width:0}
.cabin-notice {font-size:.85rem;color:#b3c2d6;margin:0;min-height:2.4em;line-height:1.4}
.cabin-deck {padding:12px 8px;background:linear-gradient(#202b3a,#151e2c);border:1px solid #ffffff16;border-radius:16px;min-width:0}
.cabin-deck header {display:flex;align-items:center;gap:8px;margin-bottom:12px;color:var(--deck-color)}
.cabin-deck h3 {margin:0;flex:1;font-size:1.05rem}.cabin-deck header span {font-size:.85rem}
.cabin-doors {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.cabin-door-slot{position:relative;min-width:0}
.door-listen{position:absolute;top:0;left:0;z-index:2;width:44px;height:44px;padding:0;border:0;border-radius:10px;background:transparent;color:#edf1f8;font:inherit;font-size:22px;cursor:pointer}.door-listen:disabled{opacity:.5;cursor:default}
.cabin-door {width:100%;position:relative;isolation:isolate;overflow:hidden;height:166px;min-width:0;padding:10px 2px 7px;color:#edf1f8;border:1px solid var(--deck-color);border-radius:13px 13px 7px 7px;background:#090e17;font:inherit;cursor:pointer}
.door-leaf {position:absolute;top:0;bottom:0;width:50%;z-index:-1;background:linear-gradient(110deg,#3a4757,#1c2634);transition:transform 400ms ease}
.door-leaf.left {left:0;border-right:1px solid #0005}.door-leaf.right {right:0}
.door-person {display:grid;justify-items:center;gap:6px;transition:opacity 400ms ease}
.cabin-porthole {display:block;width:52px;height:52px;border:2px solid var(--deck-color);border-radius:50%;background:#050810;box-shadow:0 0 9px #0009;overflow:hidden}
.cabin-porthole img {display:block;width:100%;height:100%;object-fit:cover}
.cabin-light {display:block;width:28px;height:3px;border-radius:3px;background:var(--deck-color);box-shadow:0 0 7px var(--deck-color)}
.cabin-door strong {max-width:100%;font-size:11px;line-height:1.2;white-space:nowrap}
.cabin-door.empty {border-color:#3b4657;color:#778294}.empty .door-leaf {background:linear-gradient(#1c2532,#101722)}.empty .cabin-porthole {border-color:#394251}.empty .cabin-light {background:#333b47;box-shadow:none}
.cabin-door.opening .door-leaf.left {transform:translateX(-100%)}.cabin-door.opening .door-leaf.right {transform:translateX(100%)}.cabin-door.opening .door-person {opacity:0}
.cabin-door:disabled {cursor:wait}
@media(prefers-reduced-motion:reduce){.door-leaf,.door-person {transition:none}}
</style>
