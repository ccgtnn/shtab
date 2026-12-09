<script setup lang="ts">
import { computed,ref,watch } from 'vue'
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
 <section class="cabin-room" :class="{sleeping:phase==='sleep','with-figure':!!figure}">
  <img class="cabin-background" :class="{loaded}" :src="artUrl(background)" alt="" loading="lazy" decoding="async" @load="loaded=true">
  <div class="cabin-shade" aria-hidden="true" />
  <div class="room-content">
   <ScreenHeader :title="'Каюта · '+hero.name" @back="$emit('back')" />
   <div v-if="figure" class="cabin-stage">
    <img class="cabin-stage-background" :src="artUrl(background)" alt="" loading="lazy" decoding="async">
    <span class="figure-shadow" aria-hidden="true" />
    <img class="cabin-figure" :src="artUrl(figure)" :alt="hero.name" loading="lazy" decoding="async">
   </div>
   <div v-else class="cabin-hero-art"><img :src="artUrl(story?.roomArt??'hero-'+hero.id)" :alt="hero.name" loading="lazy" decoding="async"></div>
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
.cabin-stage{--cabin-floor:78%;--cabin-figure-height:62%;position:relative;isolation:isolate;width:calc(100% + 32px);margin-inline:-16px;aspect-ratio:2/3;max-height:70dvh;overflow:hidden}.cabin-stage-background{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cabin-figure{position:absolute;z-index:2;left:50%;bottom:calc(100% - var(--cabin-floor));height:var(--cabin-figure-height);width:auto;max-width:100%;object-fit:contain;object-position:center bottom;transform:translateX(-50%)}.figure-shadow{position:absolute;z-index:1;left:50%;top:var(--cabin-floor);width:26%;height:3%;border-radius:50%;background:#07030b66;filter:blur(4px);transform:translate(-50%,-50%)}.sleeping .cabin-stage-background,.sleeping .cabin-figure{filter:brightness(.25)}

.trust-button.primary{font-size:22px;text-align:center}.trust-button.primary small{font-size:12px}
.cabin-room{position:fixed;inset:var(--cabin-top,0px) 0 calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom));z-index:3;overflow:auto;background:#111722;color:#e6edf7;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 24px max(16px,env(safe-area-inset-left))}
.cabin-background,.cabin-shade{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}.cabin-background{object-fit:cover;opacity:0}.cabin-background.loaded{opacity:1}.cabin-shade{background:linear-gradient(#0005,transparent 35%,#000b)}
.room-content{position:relative;max-width:430px;margin:auto;display:grid;gap:14px;padding-bottom:16px}.cabin-hero-art{height:min(65dvh,520px);margin:0 -8px -95px;mask-image:linear-gradient(#000 65%,transparent 100%)}.cabin-hero-art img{width:100%;height:100%;object-fit:contain;object-position:center top}
.cabin-greeting{position:relative;display:flex;align-items:center;gap:12px;padding:14px;border:1px solid #cfae6277;border-radius:18px;background:#111722df;backdrop-filter:blur(6px)}.cabin-greeting img{border-radius:50%;border:2px solid #cfae62;object-fit:cover}.cabin-greeting div{min-width:0}.cabin-greeting h3{margin:0;color:#eed89c;font-size:1.1rem}.cabin-greeting p{margin:8px 0 0;line-height:1.45;font-size:.94rem;overflow-wrap:anywhere}
.trust-panel{display:grid;gap:10px;background:#111722e0;border:1px solid #cfae623d;border-radius:16px;padding:14px;backdrop-filter:blur(6px)}.trust-panel h3,.trust-panel p{margin:0;line-height:1.4}.trust-panel p{font-size:.9rem;color:#ccd6e7}.trust-meter{position:relative;height:9px;background:#364255;border-radius:6px;overflow:hidden}.trust-meter span{display:block;height:100%;background:#75b7ec}.trust-meter i{position:absolute;top:0;bottom:0;width:2px;background:#111722}
.trust-button{width:100%;min-height:44px;font:inherit;padding:10px 12px;border:1px solid #9b8c73;background:#253147;border-radius:12px;color:inherit;text-align:left;cursor:pointer}.trust-button.primary{background:#395e7d}.trust-button:disabled{opacity:.5;cursor:default}
.sleeping .cabin-background,.sleeping .cabin-hero-art{filter:brightness(.25)}.sleeping .cabin-greeting img{filter:brightness(.8)}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
