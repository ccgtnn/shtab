<script setup lang="ts">
import ScreenHeader from '../ScreenHeader.vue'
import { computed,nextTick,onMounted,ref,watch } from 'vue'
import { chapterLocation,chapterStory,storyActs,enemyTeam,enemyCount,playerTeam,teamPower,teamFaction,heroDefinition,positionFor,campaignReward,neurosyncBonus,shipBattleBonuses,economyConfig,type SaveState,type Command,type StoryScene } from '../../meta'
import type { Squad,GameDay } from '../../core'
import { artUrl } from '../ship/layout'
import NeurosyncBadge from '../training/NeurosyncBadge.vue'
import BattlePortrait from './BattlePortrait.vue'
import StoryOverlay from './StoryOverlay.vue'
import CaptainsJournal from './CaptainsJournal.vue'
import type { StorySession } from './story-session'
import './campaign.css'
const props=defineProps<{state:SaveState;day:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;notice?:string;story?:StorySession}>()
const emit=defineEmits<{back:[];summon:[];battle:[];training:[]}>()
const chapter=ref(props.state.campaign.chapter),stage=ref(props.state.campaign.stage)
const selected=ref<number|null>(null),working=ref(false),error=ref('')
const carousel=ref<HTMLElement|null>(null),stages=ref<HTMLElement|null>(null)
const chapters=computed(()=>Array.from({length:Math.max(10,props.state.campaign.chapter+1)-Math.max(1,props.state.campaign.chapter-9)+1},(_,i)=>chapterLocation(Math.max(1,props.state.campaign.chapter-9)+i)))
const chapterInfo=computed(()=>chapterLocation(chapter.value))
const unlocked=(n:number,m:number)=>n<props.state.campaign.chapter||(n===props.state.campaign.chapter&&m<=props.state.campaign.stage)
const cleared=(n:number,m:number)=>n<props.state.campaign.chapter||(n===props.state.campaign.chapter&&m<props.state.campaign.stage)
const enemies=computed(()=>enemyTeam(chapter.value,stage.value))
const players=computed(()=>playerTeam(props.state,undefined,props.day))
const shipBonuses=computed(()=>shipBattleBonuses(props.state))
const neuroBonus=computed(()=>neurosyncBonus(props.state,props.day))
const bonus=computed(()=>teamFaction(players.value))
const bonusFaction=computed(()=>bonus.value?players.value.map(u=>heroDefinition(u.heroId)?.faction).find(f=>f&&players.value.filter(u=>heroDefinition(u.heroId)?.faction===f).length>=3):undefined)
const required=computed(()=>enemyCount(chapter.value,stage.value))
const reward=computed(()=>campaignReward(chapter.value,stage.value,economyConfig,props.state.compartments.bridge))
const portrait=(id:string)=>artUrl('hero-'+id+'-face')
const candidates=computed(()=>selected.value===null?[]:Object.keys(props.state.heroes).flatMap(id=>{
  const hero=heroDefinition(id)
  return hero&&positionFor(hero)===(selected.value!<2?'front':'back')&&(!props.state.squad.includes(id)||props.state.squad[selected.value!]===id)?[hero]:[]
}))
const missing=ref<string[]>([])
const journal=ref(false)
const cards=ref<StoryScene[]>([])
const intro=ref<StoryScene|null>(null)
const title=computed(()=>storyActs[Math.floor((chapter.value-1)/10)]?.name??'Эхо Разлома')
watch([chapter,()=>props.story],([number,session])=>{
  cards.value=session&&number<=props.state.campaign.chapter
    ? chapterStory(number).filter(scene=>(scene.kind==='arrival'||scene.kind==='prologue')&&!session.has(scene)):[]
},{immediate:true})
function nextCard(){
  const scene=cards.value[0]
  if(scene)props.story?.mark(scene)
  cards.value=cards.value.slice(1)
}
function startFight(){
  if(working.value||intro.value||cards.value.length||!unlocked(chapter.value,stage.value)||players.value.length<required.value||props.busy)return
  const boss=stage.value===20&&!cleared(chapter.value,20)?chapterStory(chapter.value).find(scene=>scene.kind==='boss'):undefined
  if(boss&&props.story&&!props.story.has(boss))intro.value=boss
  else void fight()
}
function finishIntro(){
  if(!intro.value)return
  props.story?.mark(intro.value)
  intro.value=null
  void fight()
}
watch(stage,()=>{void nextTick(()=>center(stages.value))})
function center(root:HTMLElement|null){
  root?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView?.({block:'nearest',inline:'center',behavior:'instant'})
}
async function centerCurrent(){await nextTick();center(carousel.value);center(stages.value)}
onMounted(()=>{void centerCurrent()})
watch(()=>props.state.campaign,()=>{if(!unlocked(chapter.value,stage.value)){chapter.value=props.state.campaign.chapter;stage.value=props.state.campaign.stage}void centerCurrent()})
function selectChapter(n:number){
  chapter.value=n
  stage.value=n===props.state.campaign.chapter?props.state.campaign.stage:1
  void centerCurrent()
}
async function setSlot(id:string|null){
  if(selected.value===null||working.value||props.busy)return
  const slots:Squad=[...props.state.squad];slots[selected.value]=id
  working.value=true;error.value=''
  try{if(await props.dispatch({type:'squad-set',slots}))selected.value=null;else error.value='Не удалось изменить отряд.'}finally{working.value=false}
}
async function fight(){
  if(!unlocked(chapter.value,stage.value)||players.value.length<required.value||working.value||props.busy)return
  working.value=true;error.value=''
  const seed=props.state.campaignRng
  try{
    const ok=await props.dispatch({type:'battle-resolve',chapter:chapter.value,stage:stage.value,seed})
    await nextTick()
    if(ok&&props.state.lastBattle&&props.state.campaignRng!==seed)emit('battle')
    else error.value='Бой не удалось сохранить.'
  }finally{working.value=false}
}
</script>
<template>
<CaptainsJournal v-if="journal&&story" :chapter="state.campaign.chapter" :session="story" @back="journal=false" />
<section v-else class="campaign-view">
  <ScreenHeader title="Кампания" @back="$emit('back')" />
  <p class="ship-small">{{ title }}</p>
  <button v-if="story" class="ship-button" @click="journal=true">Журнал капитана</button>
  <div ref="carousel" class="location-carousel" aria-label="Главы">
    <button v-for="loc in chapters" :key="loc.chapter" class="location-card" :aria-current="loc.chapter===chapter" @click="selectChapter(loc.chapter)">
      <img v-if="!missing.includes(loc.id)" :src="artUrl('loc-'+loc.id)" :style="{filter:'hue-rotate('+loc.hue+'deg)'}" loading="lazy" alt="" @error="missing.push(loc.id)">
      <span class="location-label">Глава {{ loc.chapter }} · {{ loc.name }}</span>
    </button>
  </div>
  <h3>{{ chapterInfo.name }}</h3>
  <div ref="stages" class="stage-strip" aria-label="Этапы">
    <button v-for="n in 20" :key="n" class="stage-dot" :class="{boss:n%5===0,chosen:n===stage}" :aria-current="n===stage" :disabled="!unlocked(chapter,n)" :aria-label="'Этап '+chapter+'-'+n" @click="stage=n">{{ n%5===0?'♛ ':'' }}{{ n }}<span>{{ cleared(chapter,n)?'✓':unlocked(chapter,n)?'●':'🔒' }}</span></button>
  </div>
  <section class="ship-placeholder campaign-prep">
    <h3>Этап {{ chapter }}-{{ stage }} · сила врагов {{ teamPower(enemies).toLocaleString('ru-RU') }}</h3>
    <figure v-if="stage===20" class="chapter-boss-splash"><img :src="artUrl('boss-'+chapterInfo.bossArtId)" :alt="chapterInfo.bossName" width="720" height="1080"><figcaption>{{ chapterInfo.bossName }}</figcaption></figure>
    <div class="campaign-enemies"><span v-for="u in enemies" :key="u.id"><BattlePortrait :unit="u" enemy /><small>{{ u.bossName||'ур. '+u.level }}</small></span></div>
    <template v-for="(row,index) in [[0,1],[2,3,4]]" :key="index">
      <p>{{ index===0?'Передний ряд':'Задний ряд' }}</p>
      <div class="squad-row"><button v-for="i in row" :key="i" class="squad-slot" :disabled="busy||working" :aria-label="'Слот '+(i+1)" @click="selected=i"><img v-if="state.squad[i]" :src="portrait(state.squad[i]!)" :alt="heroDefinition(state.squad[i]!)?.name"><span v-else>+</span></button></div>
    </template>
    <p>Сила отряда {{ teamPower(players,economyConfig,1+neuroBonus,shipBonuses.attackMultiplier).toLocaleString('ru-RU') }}</p>
    <p class="faction-bonus"><img v-if="bonusFaction" :src="artUrl('faction-'+bonusFaction)" width="28" height="28" alt="">Бонус фракции: +{{ Math.round(bonus*100) }}%</p>
    <p v-if="shipBonuses.attackMultiplier>1||shipBonuses.startingEnergy>0" class="ship-small">Корабль: атака +{{ Number(((shipBonuses.attackMultiplier-1)*100).toFixed(2)) }}%, энергия +{{ Number(shipBonuses.startingEnergy.toFixed(2)) }}</p>
    <NeurosyncBadge :bonus="neuroBonus" link @open="$emit('training')" />
    <p v-if="players.length<required">Нужно героинь: {{ required }}. <button class="ship-button" @click="$emit('summon')">Призовите героинь</button></p>
    <p v-if="cleared(chapter,stage)">Повторный бой — без наград.</p>
    <p v-else-if="unlocked(chapter,stage)" class="ship-small">Награда: {{ Math.floor(reward.credits) }} кредитов · {{ Math.floor(reward.heroXp) }} опыта · {{ reward.crystals }} кристаллов<span v-if="stage===20"> · 1 призыв</span></p>
    <button class="ship-button" :disabled="busy||working||!unlocked(chapter,stage)||players.length<required" @click="startFight">В бой</button>
    <button v-if="state.lastBattle" class="ship-button" @click="$emit('battle')">Последний бой</button>
  </section>
  <section v-if="selected!==null" class="ship-placeholder squad-picker">
    <h3>Выберите героиню</h3>
    <button v-for="hero in candidates" :key="hero.id" class="ship-button squad-option" :disabled="busy||working" @click="setSlot(hero.id)"><img :src="portrait(hero.id)" alt="">{{ hero.name }} · ур. {{ state.heroes[hero.id]?.level }}</button>
    <p v-if="!candidates.length">Нет доступных героинь этой позиции.</p>
    <button class="ship-button" :disabled="busy||working" @click="setSlot(null)">Освободить слот</button>
    <button class="ship-button" @click="selected=null">Закрыть</button>
  </section>
  <p v-if="error||notice" role="status">{{ error||notice }}</p>
  <StoryOverlay v-if="cards[0]" :key="cards[0].key" :scene="cards[0]" @done="nextCard" />
  <StoryOverlay v-else-if="intro" :key="intro.key" :scene="intro" intro @done="finishIntro" />
</section>
</template>
