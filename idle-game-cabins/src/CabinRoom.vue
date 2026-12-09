<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref,watch } from 'vue'
import { cabinBackgroundFor,figureFor,sceneAccess,valeScenes,holidayGreeting,newYearGiftAvailable,newYearSceneAvailable,phraseIndex as eveningIndex,relationship,activeEvents,initialCabins,newChapters,type CabinHero,type EveningPhase,type CabinsState,type CabinsFacts,type CabinEvent } from './logic'
import { comfortPrices } from './content/trust'
import { storyFor } from './content/stories'
import ScreenHeader from './ScreenHeader.vue'
import NewYearScene from './NewYearScene.vue'
import ArcScene from './ArcScene.vue'
import TrustInteraction from './TrustInteraction.vue'
import { eveningPhrases } from './content/evening'
import { greetingFor } from './content/greetings'
const props=withDefaults(defineProps<{hero:CabinHero;heroes?:readonly CabinHero[];artUrl:(id:string)=>string;phase?:EveningPhase;nightDay?:string;cabins?:CabinsState;facts?:CabinsFacts;busy?:boolean;dispatch?:(action:unknown)=>unknown}>(),{phase:'day',nightDay:'1970-01-01',busy:false})
defineEmits<{back:[]}>()
const headerElement=ref<globalThis.HTMLElement|null>(null),headerHeight=ref<number|null>(null)
const figureSize=ref<Record<string,string>>({})
let headerObserver:globalThis.ResizeObserver|undefined
function measureHeader(){
 const height=headerElement.value?.getBoundingClientRect().height
 if(height&&height>0)headerHeight.value=height
}
function measureFigure(event:globalThis.Event){
 const image=event.target as globalThis.HTMLImageElement
 if(image.naturalWidth&&image.naturalHeight)figureSize.value={
  '--cabin-figure-source-height':image.naturalHeight+'px',
  '--cabin-figure-ratio':String(image.naturalWidth/image.naturalHeight),
 }
}
onMounted(()=>{
 measureHeader()
 if(typeof globalThis.ResizeObserver!=='undefined'){
  headerObserver=new globalThis.ResizeObserver(measureHeader)
  if(headerElement.value)headerObserver.observe(headerElement.value)
 }
 globalThis.addEventListener('resize',measureHeader)
})
onBeforeUnmount(()=>{headerObserver?.disconnect();globalThis.removeEventListener('resize',measureHeader)})
const state=computed(()=>props.cabins??initialCabins())
const room=computed(()=>relationship(state.value,props.hero.id))
const facts=computed<CabinsFacts>(()=>props.facts??{serverDay:null,nowMs:0,ownedHeroes:[props.hero.id],today:null,yesterday:null,balances:{credits:0,heroXp:0,essence:0,crystals:0}})
const greeting=computed(()=>props.phase==='sleep'?'Спит. Загляни утром':holidayGreeting(facts.value.serverDay,props.hero.id)??(props.phase==='evening'?eveningPhrases[eveningIndex(props.nightDay,eveningPhrases.length,props.hero.id)]:greetingFor(props.hero.id)))
const events=computed(()=>props.phase==='sleep'?[]:activeEvents(state.value,facts.value).filter(e=>e.heroId===props.hero.id))
const story=computed(()=>storyFor(props.hero.id))
const background=computed(()=>cabinBackgroundFor(props.hero.faction,room.value.comfort))
const figure=computed(()=>figureFor(props.hero.id,room.value.trust))
watch(background,()=>{loaded.value=false})
const topics=computed(()=>(story.value?.topics??[]).map((t,i)=>({...t,index:i})).filter(t=>t.trust<=room.value.trust))
const chapters=computed(()=>(story.value?.chapters??[]).map((c,i)=>({...c,index:i})).filter(c=>c.trust<=room.value.trust))
const nextChapter=computed(()=>story.value?.chapters.find(c=>c.trust>room.value.trust)??null)
const price=computed(()=>comfortPrices[room.value.comfort-1])
const arcScene=ref<string|null>(null)
const arcs=computed(()=>valeScenes.map(scene=>({...scene,access:sceneAccess(room.value,scene,facts.value.serverDay)})))
async function openArc(sceneId:string){
 const scene=arcs.value.find(scene=>scene.id===sceneId)
 if(!scene||props.busy||working.value)return
 if(scene.access.active){arcScene.value=sceneId;return}
 if(!scene.access.canStart||!props.dispatch)return
 working.value=true
 try{if(await props.dispatch({type:'arc-start',heroId:'vale',sceneId,day:facts.value.serverDay})!==false)arcScene.value=sceneId}finally{working.value=false}
}
const holidayScene=ref(false)
const holidayGift=computed(()=>newYearGiftAvailable(state.value,facts.value,props.hero.id))
const holidayChapter=computed(()=>newYearSceneAvailable(state.value,facts.value,props.hero.id))
const loaded=ref(false),confirm=ref(false),working=ref(false),notice=ref('')
const interaction=ref<{event?:CabinEvent;topic?:number;chapter?:number}|null>(null)
watch(()=>props.phase,phase=>{if(phase==='sleep')interaction.value=null})
async function claimHolidayGift(){
 if(props.busy||working.value||!props.dispatch)return
 working.value=true
 try{notice.value=await props.dispatch({type:'ny-gift',day:facts.value.serverDay,heroId:props.hero.id})===false?'Подарок сейчас недоступен':'Подарок получен'}finally{working.value=false}
}
async function upgrade(){
 if(props.busy||working.value||!props.dispatch)return
 working.value=true
 try{if(await props.dispatch({type:'comfort',heroId:props.hero.id,level:room.value.comfort+1})===false)notice.value='Не хватает ресурсов или действие недоступно';else confirm.value=false}finally{working.value=false}
}
</script>
<template>
 <section class="cabin-room" :class="{sleeping:phase==='sleep','with-figure':!!figure}" :style="headerHeight?{'--cabin-header-height':headerHeight+'px'}:undefined">
  <img class="cabin-background" :class="{loaded}" :src="artUrl(background)" alt="" loading="lazy" decoding="async" @load="loaded=true">
  <div class="cabin-shade" aria-hidden="true" />
  <img v-if="figure" class="cabin-figure cabin-figure-fixed" :style="figureSize" :src="artUrl(figure)" :alt="hero.name" loading="lazy" decoding="async" @load="measureFigure">
  <div ref="headerElement" class="cabin-room-header"><ScreenHeader :title="'Каюта · '+hero.name" @back="$emit('back')" /></div>
  <div class="room-content">
   <div class="cabin-content-spacer" :class="{'cabin-content-spacer-compact':!figure}" aria-hidden="true" />
   <article class="cabin-greeting"><img :src="artUrl('hero-'+hero.id+'-face')" :alt="hero.name" width="64" height="64"><div><h3>{{ hero.name }} · Уют {{ room.comfort }}</h3><p>{{ greeting }}</p></div></article>
   <section v-if="holidayGift||holidayChapter" class="trust-panel holiday-actions">
    <button v-if="holidayGift" class="trust-button" :disabled="busy||working" @click="claimHolidayGift">🎁 Подарок тебе</button>
    <button v-if="holidayChapter" class="trust-button" :disabled="busy||working" @click="holidayScene=true">🎄 Новогодняя сценка</button>
   </section>
   <section class="trust-panel">
    <h3>Доверие {{ room.trust }}</h3>
    <div class="trust-meter" role="meter" aria-label="Доверие" :aria-valuenow="room.trust" aria-valuemin="0" aria-valuemax="100"><span :style="{width:room.trust+'%'}"/><i v-for="mark in [25,50,75]" :key="mark" :style="{left:mark+'%'}"/></div>
    <p v-if="room.trust===100">Доверие полное. Любовь откроется позже</p>
    <p v-else-if="nextChapter">Следующая глава: {{ nextChapter.trust }} доверия</p>
    <button v-for="event in events" :key="event.line" class="trust-button primary" :aria-label="event.kind==='dialogue'?'Разговор, +2 доверия':'Подарок, +3 доверия'" :disabled="busy" @click="interaction={event}">{{ event.kind==='dialogue'?'💬':'🎁' }} <small>{{ event.kind==='dialogue'?'+2':'+3' }}</small></button>
   </section>
   <section v-if="hero.id==='vale'" class="trust-panel"><h3>Разговоры</h3>
    <button v-for="scene in arcs" :key="scene.id" class="trust-button" :disabled="busy||working||(!scene.access.active&&!scene.access.canStart)" @click="openArc(scene.id)">{{ scene.id }} · {{ scene.title }}<span v-if="scene.access.active"> · Продолжить</span><span v-else-if="scene.access.completed"> · ✓</span><span v-else-if="room.trust<scene.trust"> · 🔒 Нужно доверие {{ scene.trust }}</span><span v-else-if="!scene.access.ordered"> · 🔒</span><span v-else-if="room.sceneDay===facts.serverDay"> · Завтра</span></button>
   </section>
   <section v-else-if="topics.length" class="trust-panel"><h3>🗨 Общие темы</h3>
    <button v-for="topic in topics" :key="topic.index" class="trust-button" :aria-label="'Общая тема: '+topic.question" :disabled="busy||!facts.serverDay||room.topics.includes(topic.index)||room.failedTopics[String(topic.index)]===facts.serverDay" @click="interaction={topic:topic.index}">🗨 {{ topic.question }}{{ room.topics.includes(topic.index)?' · ✓':room.failedTopics[String(topic.index)]===facts.serverDay?' · Завтра':'' }}</button>
   </section>
   <section class="trust-panel">
    <template v-if="story"><h3>{{ story.title }}</h3><p>История {{ room.chapters.length }}/4</p>
     <button v-for="chapter in chapters" :key="chapter.index" class="trust-button" :aria-label="'Глава: '+chapter.title" :disabled="busy" @click="interaction={chapter:chapter.index}">📖 {{ chapter.index+1 }}. {{ chapter.title }}{{ room.chapters.includes(chapter.index)?' · Перечитать':newChapters(state,hero.id).some(c=>c.index===chapter.index)?' · Новая глава':'' }}</button>
    </template><p v-else>История ещё пишется</p>
   </section>
   <section class="trust-panel"><h3>Уют {{ room.comfort }}{{ price?' → '+(room.comfort+1):' · Максимум' }}</h3>
    <template v-if="price"><p>{{ price.credits.toLocaleString('ru-RU') }} кредитов · {{ price.essence }} эссенции</p>
     <p>+5 доверия</p><button v-if="!confirm" class="trust-button" :disabled="busy" @click="confirm=true">Улучшить уют</button>
     <template v-else><p>Подтвердить покупку за {{ price.credits.toLocaleString('ru-RU') }} кредитов и {{ price.essence }} эссенции?</p><button class="trust-button" :disabled="busy||working" @click="upgrade">Подтвердить</button><button class="trust-button" @click="confirm=false">Отмена</button></template>
    </template><p v-if="notice" role="status">{{ notice }}</p>
   </section>
  </div>
  <ArcScene v-if="arcScene" :scene-id="arcScene" :state="state" :art-url="artUrl" :busy="busy" :dispatch="dispatch??(()=>false)" @close="arcScene=null" />
  <NewYearScene v-if="holidayScene" :hero-id="hero.id" :name="hero.name" :day="facts.serverDay??nightDay" :art-url="artUrl" :busy="busy" :dispatch="dispatch??(()=>false)" @close="holidayScene=false" />
  <TrustInteraction v-if="interaction" :key="JSON.stringify(interaction)" v-bind="interaction" :state="state" :heroes="heroes" :owned-heroes="facts.ownedHeroes" :hero-id="hero.id" :trust="room.trust" :art-url="artUrl" :day="facts.serverDay??nightDay" :busy="busy" :dispatch="dispatch??(()=>false)" @close="interaction=null" />
 </section>
</template>
<style scoped>
.cabin-room{--cabin-figure-top:calc(var(--cabin-top,0px) + max(16px,env(safe-area-inset-top)) + var(--cabin-header-height,56px) + 16px);--cabin-figure-height:108dvh}
.cabin-figure-fixed{position:fixed;z-index:1;left:50%;top:var(--cabin-figure-top);height:min(var(--cabin-figure-height),var(--cabin-figure-source-height,1080px));width:auto;max-width:none;object-fit:contain;object-position:center top;transform:translateX(-50%);pointer-events:none}
.cabin-room-header{position:sticky;top:0;z-index:3;max-width:430px;margin:auto;padding-bottom:12px;background:#111722}
.cabin-content-spacer{height:max(0px,calc(62dvh - var(--cabin-top,0px) - max(16px,env(safe-area-inset-top)) - var(--cabin-header-height,56px) - 14px));pointer-events:none}
.cabin-content-spacer-compact{height:min(12dvh,88px)}
@media(min-width:600px){.cabin-figure-fixed{height:min(var(--cabin-figure-height),var(--cabin-figure-source-height,1080px),calc(45vw / var(--cabin-figure-ratio,.275)))}}

.trust-button.primary{font-size:22px;text-align:center}.trust-button.primary small{font-size:12px}
.cabin-room{position:fixed;inset:var(--cabin-top,0px) 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:3;overflow:auto;background:#111722;color:#e6edf7;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 24px max(16px,env(safe-area-inset-left))}
.cabin-background,.cabin-shade{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}.cabin-background{z-index:0;object-fit:cover;opacity:0}.cabin-background.loaded{opacity:1}.cabin-shade{z-index:0;background:linear-gradient(#0005,transparent 35%,#000b)}
.room-content{position:relative;z-index:2;max-width:430px;margin:auto;display:grid;gap:14px;padding-bottom:16px}
.cabin-greeting{position:relative;display:flex;align-items:center;gap:12px;padding:14px;border:1px solid #cfae6277;border-radius:18px;background:#111722}.cabin-greeting img{border-radius:50%;border:2px solid #cfae62;object-fit:cover}.cabin-greeting div{min-width:0}.cabin-greeting h3{margin:0;color:#eed89c;font-size:1.1rem}.cabin-greeting p{margin:8px 0 0;line-height:1.45;font-size:.94rem;overflow-wrap:anywhere}
.trust-panel{display:grid;gap:10px;background:#111722;border:1px solid #cfae623d;border-radius:16px;padding:14px}.trust-panel h3,.trust-panel p{margin:0;line-height:1.4}.trust-panel p{font-size:.9rem;color:#ccd6e7}.trust-meter{position:relative;height:9px;background:#364255;border-radius:6px;overflow:hidden}.trust-meter span{display:block;height:100%;background:#75b7ec}.trust-meter i{position:absolute;top:0;bottom:0;width:2px;background:#111722}
.trust-button{width:100%;min-height:44px;font:inherit;padding:10px 12px;border:1px solid #9b8c73;background:#253147;border-radius:12px;color:inherit;text-align:left;cursor:pointer}.trust-button.primary{background:#395e7d}.trust-button:disabled{opacity:.5;cursor:default}
.sleeping .cabin-background,.sleeping .cabin-figure{filter:brightness(.25)}.sleeping .cabin-greeting img{filter:brightness(.8)}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
