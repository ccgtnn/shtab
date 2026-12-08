<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,nextTick,onMounted,ref,watch } from 'vue'
import { chapterLocation,chapterStory,storyActs,enemyTeam,enemyCount,playerTeam,teamPower,teamFaction,heroDefinition,positionFor,campaignReward,neurosyncBonus,shipBattleBonuses,economyConfig,type SaveState,type Command,type StoryScene } from '../../meta'
import type { Squad,GameDay } from '../../core'
import { artUrl } from '../ship/layout'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
import { powerComparison } from './power-comparison'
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
const details=ref(false)
const chapterInfo=computed(()=>chapterLocation(chapter.value))
const unlocked=(n:number,m:number)=>n<props.state.campaign.chapter||(n===props.state.campaign.chapter&&m<=props.state.campaign.stage)
const cleared=(n:number,m:number)=>n<props.state.campaign.chapter||(n===props.state.campaign.chapter&&m<props.state.campaign.stage)
const enemies=computed(()=>enemyTeam(chapter.value,stage.value))
const players=computed(()=>playerTeam(props.state,undefined,props.day))
const shipBonuses=computed(()=>shipBattleBonuses(props.state))
const neuroBonus=computed(()=>neurosyncBonus(props.state,props.day))
const bonus=computed(()=>teamFaction(players.value))
const bonusFaction=computed(()=>bonus.value?players.value.map(u=>heroDefinition(u.heroId)?.faction).find(f=>f&&players.value.filter(u=>heroDefinition(u.heroId)?.faction===f).length>=3):undefined)
const ourPower=computed(()=>teamPower(players.value,economyConfig,1+neuroBonus.value,shipBonuses.value.attackMultiplier))
const enemyPower=computed(()=>teamPower(enemies.value))
const comparison=computed(()=>powerComparison(ourPower.value,enemyPower.value))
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
<section v-else class="campaign-view campaign-polished">
  <div class="campaign-backdrop" aria-hidden="true"><img :src="artUrl('loc-'+chapterInfo.id)" alt=""></div>
  <ScreenHeader title="Кампания" :subtitle="title" @back="$emit('back')">
    <button v-if="story" class="ship-button journal-button" aria-label="Журнал капитана" @click="journal=true">Журнал</button>
  </ScreenHeader>
  <div ref="carousel" class="location-carousel" aria-label="Главы">
    <button v-for="loc in chapters" :key="loc.chapter" class="location-card" :aria-current="loc.chapter===chapter" @click="selectChapter(loc.chapter)">
      <img v-if="!missing.includes(loc.id)" :src="artUrl('loc-'+loc.id)" :style="{filter:'hue-rotate('+loc.hue+'deg)'}" loading="lazy" alt="" @error="missing.push(loc.id)">
      <span class="location-label">Глава {{ loc.chapter }} · {{ loc.name }}</span>
    </button>
  </div>
  <div ref="stages" class="stage-strip" aria-label="Этапы">
    <button v-for="n in 20" :key="n" class="stage-dot" :class="{boss:n%5===0,chosen:n===stage,cleared:cleared(chapter,n)}" :aria-current="n===stage" :disabled="!unlocked(chapter,n)" :aria-label="'Этап '+chapter+'-'+n" @click="stage=n">{{ n }}</button>
  </div>
  <section class="campaign-prep">
    <div class="prep-opponents">
      <figure v-if="stage===20" class="chapter-boss-splash">
        <img :src="artUrl('boss-'+chapterInfo.bossArtId)" :alt="chapterInfo.bossName" width="720" height="1080">
        <figcaption>{{ chapterInfo.bossName }}</figcaption>
      </figure>
      <div class="campaign-enemies">
        <span v-for="u in (stage===20?enemies.slice(1):enemies)" :key="u.id" class="prep-enemy" :class="'prep-rarity-'+heroDefinition(u.heroId)?.rarity">
          <BattlePortrait :unit="u" enemy />
          <b>{{ u.level }}</b><em>{{ '★'.repeat(u.stars) }}</em>
        </span>
      </div>
    </div>
    <div class="power-versus">
      <div><small>Отряд</small><strong>{{ formatInteger(ourPower) }}</strong></div>
      <b>VS</b>
      <div><small>Враги</small><strong>{{ formatInteger(enemyPower) }}</strong></div>
      <div class="power-comparison" :class="comparison.color" role="meter" :aria-label="comparison.label" :aria-valuenow="ourPower" :aria-valuemax="Math.max(enemyPower,ourPower)" aria-valuemin="0"><span :style="{transform:'scaleX('+comparison.share/100+')'}"></span></div>
    </div>
    <div class="prep-squad">
      <div v-for="(row,index) in [[0,1],[2,3,4]]" :key="index" class="squad-row" :aria-label="index===0?'Передний ряд':'Задний ряд'">
        <button v-for="i in row" :key="i" class="squad-slot" :class="state.squad[i]?'prep-rarity-'+heroDefinition(state.squad[i]!)?.rarity:'prep-empty'"
          :disabled="busy||working" :aria-label="'Слот '+(i+1)" @click="selected=i">
          <template v-if="state.squad[i]">
            <img :src="portrait(state.squad[i]!)" :alt="heroDefinition(state.squad[i]!)?.name" loading="lazy">
            <small>{{ players.find(u=>u.id==='A-'+i)?.level??state.heroes[state.squad[i]!]!.level }}</small>
            <span class="prep-stars">{{ '★'.repeat(state.heroes[state.squad[i]!]!.stars) }}</span>
          </template><span v-else>+</span>
        </button>
      </div>
    </div>
    <div class="prep-bonuses">
      <button v-if="bonus>0" class="bonus-badge" @click="details=true"><img v-if="bonusFaction" :src="artUrl('faction-'+bonusFaction)" alt="">Фракция +{{ formatDecimal(bonus*100) }}%</button>
      <button v-if="shipBonuses.attackMultiplier>1||shipBonuses.startingEnergy>0" class="bonus-badge" @click="details=true">Корабль</button>
      <button v-if="neuroBonus>0" class="bonus-badge" @click="details=true">Нейросинхрон +{{ formatDecimal(neuroBonus*100) }}%</button>
    </div>
  </section>
  <footer class="prep-footer">
    <p v-if="players.length<required" class="prep-warning">Нужно героинь: {{ required }}. <button class="prep-link" @click="$emit('summon')">Призыв</button></p>
    <p v-if="cleared(chapter,stage)" class="ship-small">Повторный бой — без наград.</p>
    <div v-else-if="unlocked(chapter,stage)" class="prep-rewards" aria-label="Награда">
      <span v-for="currency in ['credits','heroXp','crystals'] as const" :key="currency"><CurrencyIcon :currency="currency" />{{ formatInteger(reward[currency]) }}</span>
      <span v-if="stage===20"><img :src="artUrl('nav-summon')" alt="">1</span>
    </div>
    <div class="prep-actions">
      <button v-if="state.lastBattle" class="prep-last" aria-label="Последний бой" @click="$emit('battle')">↻</button>
      <button class="ship-button prep-fight" :disabled="busy||working||!unlocked(chapter,stage)||players.length<required" @click="startFight">В бой</button>
    </div>
    <p v-if="error||notice" role="status">{{ error||notice }}</p>
  </footer>
  <Teleport to="body">
    <div v-if="selected!==null||details" class="prep-overlay" @click.self="selected=null;details=false">
      <section v-if="selected!==null" class="ship-placeholder squad-picker">
        <h3>Выберите героиню</h3>
        <button v-for="hero in candidates" :key="hero.id" class="ship-button squad-option" :disabled="busy||working" @click="setSlot(hero.id)"><img :src="portrait(hero.id)" alt="" loading="lazy">{{ hero.name }} · ур. {{ state.heroes[hero.id]?.level }}</button>
        <p v-if="!candidates.length">Нет доступных героинь этой позиции.</p>
        <button class="ship-button" :disabled="busy||working" @click="setSlot(null)">Освободить слот</button>
        <button class="ship-button" @click="selected=null">Закрыть</button>
      </section>
      <section v-else class="ship-placeholder prep-detail" role="dialog" aria-modal="true" aria-label="Бонусы отряда">
        <h3>Бонусы отряда</h3>
        <p v-if="bonus>0">Фракция +{{ formatDecimal(bonus*100) }}% к характеристикам отряда.</p>
        <p v-if="shipBonuses.attackMultiplier>1">Корабль · атака +{{ formatDecimal((shipBonuses.attackMultiplier-1)*100) }}%.</p>
        <p v-if="shipBonuses.startingEnergy>0">Энергия в начале боя +{{ formatDecimal(shipBonuses.startingEnergy) }}.</p>
        <p v-if="neuroBonus>0">Нейросинхрон +{{ formatDecimal(neuroBonus*100) }}% до конца игрового дня.</p>
        <button v-if="neuroBonus>0" class="ship-button" @click="$emit('training')">Тренировка дня</button>
        <button class="ship-button" @click="details=false">Закрыть</button>
      </section>
    </div>
  </Teleport>
  <StoryOverlay v-if="cards[0]" :key="cards[0].key" :scene="cards[0]" @done="nextCard" />
  <StoryOverlay v-else-if="intro" :key="intro.key" :scene="intro" intro @done="finishIntro" />
</section>
</template>

<style scoped>
.campaign-polished{height:100dvh;min-height:600px;display:flex;flex-direction:column;gap:0;position:relative;isolation:isolate;overflow:hidden;padding:env(safe-area-inset-top) 0 0}
.campaign-backdrop{position:absolute;inset:0;z-index:-1;background:#0b1422;pointer-events:none}
.campaign-backdrop img{width:100%;height:100%;object-fit:cover;object-position:center}
.campaign-backdrop::after{content:'';position:absolute;inset:0;background:linear-gradient(#0b1422d9 0,#0b142299 24%,#0b142255 42%,#0b142288 62%,#0b1422f5 88%)}
.campaign-polished :deep(.screen-header){padding:10px 14px 6px}
.campaign-polished :deep(.screen-back){width:40px;height:40px;min-width:40px;min-height:40px;background:#1b2a3ce6}
.campaign-polished :deep(.screen-header h2){font-size:17px}
.campaign-polished :deep(.screen-heading){flex:1;min-width:0}
.campaign-polished :deep(.screen-heading small){display:block;color:#b9cbe0;font-size:11px}
.journal-button{font-size:14px;font-weight:600;min-height:40px;padding:0 14px;border-radius:20px;background:#1b2a3ce6}
.location-carousel{padding:4px 14px;gap:8px;flex:none;scrollbar-width:none;scroll-padding-inline:14px}
.location-carousel::before,.location-carousel::after{content:'';flex:0 0 calc(11% - 18px)}
.location-carousel::-webkit-scrollbar,.stage-strip::-webkit-scrollbar{display:none}
.location-card{flex:0 0 78%;height:84px;aspect-ratio:auto;opacity:.6;transform:none;border:1.5px solid #ffffff2e;border-radius:14px;padding:0}
.location-card[aria-current=true]{transform:none;border-color:#f0cd7a;opacity:1}
.location-label{font-size:13px;padding:16px 10px 6px;text-align:left;line-height:1.2;background:linear-gradient(transparent,#07101ce8)}
.stage-strip{padding:6px 14px;gap:6px;flex:none;scrollbar-width:none;scroll-padding-inline:calc(50% - 18px)}
.stage-strip::before,.stage-strip::after{content:'';flex:0 0 calc(50% - 24px)}
.stage-dot{min-height:36px;min-width:36px;width:36px;height:36px;border-radius:50%;font-size:13px;font-weight:600;background:#17283be6;border:1.5px solid #4c6784}
.stage-dot.cleared{color:#7fdcb0;border-color:#4b9f7f}
.stage-dot.boss{min-width:36px;border-color:#e2b95f;border-radius:10px}
.stage-dot.chosen{background:linear-gradient(#f8df9f,#c4923e);color:#2a1d08;border-color:#fff0c4;box-shadow:0 0 12px #f3cf7a99;outline:0}
.stage-dot:disabled{opacity:.5}
.campaign-prep{display:flex;flex:1;flex-direction:column;justify-content:space-evenly;gap:8px;padding:2px 14px;min-height:0}
.prep-opponents{display:flex;gap:8px;align-items:center;justify-content:center}
.campaign-enemies{gap:8px;flex:1}
.campaign-enemies>.prep-enemy{flex:0 1 58px;display:block}
.prep-enemy{height:66px;border:2px solid var(--rarity-color,#9fb0c6);border-radius:12px;position:relative;overflow:hidden;background:#142235;box-shadow:0 5px 14px #0008}
.campaign-enemies .prep-enemy :deep(img){width:100%;height:100%;max-width:none;aspect-ratio:auto;border:0;border-radius:0;object-fit:cover;filter:none;display:block}
.prep-enemy b{position:absolute;top:0;left:0;font-size:10px;padding:1px 5px;background:#07101cd0;border-radius:0 0 8px 0}
.prep-enemy em{position:absolute;inset:auto 0 0;text-align:center;font:10px/14px system-ui;color:#ffd97d;background:linear-gradient(transparent,#07101ce8)}
.chapter-boss-splash{margin:0;display:grid;gap:4px;flex:0 0 100px;width:100px;text-align:center}
.chapter-boss-splash img{width:100%;height:110px;aspect-ratio:auto;object-fit:cover;object-position:50% 20%;border-radius:12px;border:2px solid #d5b371}
.chapter-boss-splash figcaption{font-size:11px;line-height:1.2;color:#f1d08a;overflow-wrap:anywhere}
.prep-opponents:has(.chapter-boss-splash) .campaign-enemies{display:flex;flex-wrap:wrap;flex:0 1 160px}
.prep-opponents:has(.chapter-boss-splash) .prep-enemy{flex-basis:58px}
.power-versus{display:grid;grid-template-columns:1fr 44px 1fr;align-items:center;text-align:center;text-shadow:0 1px 4px #000c}
.power-versus small{display:block;font-size:11px;color:#c6d6e8}
.power-versus strong{font-size:23px;font-variant-numeric:tabular-nums}
.power-versus b{font-size:24px;font-weight:900;font-style:italic;color:#f4cf7d;text-shadow:0 0 14px #f4b04c}
.power-comparison{grid-column:1/-1;height:6px;border-radius:9px;overflow:hidden;background:#e0707c;margin-top:5px}
.power-comparison span{display:block;width:100%;height:100%;transform-origin:left;background:#f0cd6f}
.prep-squad{display:grid;gap:8px}.squad-row{gap:8px}
.squad-slot{border:2px solid var(--rarity-color,#7895ac);border-radius:12px;width:72px;height:82px;aspect-ratio:auto;font-size:2rem;position:relative;box-shadow:0 5px 14px #0008}
.squad-slot img{width:100%;height:100%;object-fit:cover}
.squad-slot small{position:absolute;top:0;left:0;padding:1px 5px;border-radius:0 0 8px 0;background:#07101cd0;font-size:10px;color:white}
.prep-stars{position:absolute;bottom:0;left:0;right:0;background:linear-gradient(transparent,#07101ce8);color:#ffd97d;font-size:10px;line-height:14px}
.prep-rarity-R{--rarity-color:#9fb0c6}.prep-rarity-SR{--rarity-color:#b98cf5}.prep-rarity-SSR{--rarity-color:#f0c764}
.prep-bonuses{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.bonus-badge{display:flex;align-items:center;gap:3px;padding:5px 10px;border:1px solid #7fc4ff44;border-radius:20px;background:#12283ce0;color:#d9e9f6;font:600 12px system-ui;min-height:28px}
.bonus-badge img{width:17px;height:17px}
.prep-footer{padding:8px max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));flex:none;display:grid;gap:8px}
.prep-rewards{display:flex;justify-content:center;gap:16px;font-size:14px;font-weight:700}
.prep-rewards span{display:flex;align-items:center;gap:5px}.prep-rewards img{width:24px;height:24px;object-fit:contain}
.prep-warning,.prep-footer>.ship-small,.prep-footer>[role=status]{font-size:12px;text-align:center}
.prep-warning{color:#efc48b}.prep-link{background:none;border:0;color:var(--ship-accent);font:inherit}
.prep-actions{display:flex;gap:8px}
.prep-fight{flex:1;height:54px;min-width:0;border-radius:16px;background:linear-gradient(#fbe7ad,#d9a94e 55%,#b98432);color:#2b1d07;font-weight:800;font-size:20px;border:1px solid #fff2c8;box-shadow:0 4px 18px #e0aa4a55}
.prep-fight:active{transform:scale(.985)}.prep-fight:disabled{opacity:.45}
.prep-last{width:54px;height:54px;flex:none;border-radius:16px;background:#1b2a3ce6;color:#b9d6f2;font-size:26px;border:1px solid #ffffff22}
.prep-overlay{position:fixed;inset:0;z-index:75;background:#020812bc;display:grid;align-items:end;justify-items:center;padding:12px}
.prep-overlay>section{max-height:85dvh;overflow:auto;width:min(100%,420px);background:var(--ship-bg);color:var(--ship-text);padding:16px}
.prep-detail{display:grid;gap:12px}
@media(max-height:690px){
.location-card{height:56px}.squad-slot{width:60px;height:66px}.prep-enemy{height:56px}.campaign-enemies>.prep-enemy{flex-basis:50px}
.prep-opponents:has(.chapter-boss-splash) .prep-enemy{flex-basis:50px}
.chapter-boss-splash{flex-basis:84px;width:84px}.chapter-boss-splash img{height:88px}
.prep-squad{gap:6px}.campaign-prep{gap:6px}
}
@media(prefers-reduced-motion:reduce){.prep-fight:active{transform:none}}
</style>
