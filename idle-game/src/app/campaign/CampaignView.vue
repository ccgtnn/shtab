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
  <ScreenHeader title="Кампания" @back="$emit('back')">
    <button v-if="story" class="ship-button journal-button" aria-label="Журнал капитана" @click="journal=true">Журнал</button>
  </ScreenHeader>
  <p class="ship-small">{{ title }}</p>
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
  <section class="campaign-prep">
    <div class="prep-opponents">
      <figure v-if="stage===20" class="chapter-boss-splash">
        <img :src="artUrl('boss-'+chapterInfo.bossArtId)" :alt="chapterInfo.bossName" width="720" height="1080">
        <figcaption>{{ chapterInfo.bossName }}</figcaption>
      </figure>
      <div class="campaign-enemies">
        <span v-for="u in enemies" :key="u.id" class="prep-enemy" :class="'prep-rarity-'+heroDefinition(u.heroId)?.rarity">
          <BattlePortrait :unit="u" enemy />
          <small>Ур. {{ u.level }} · {{ '★'.repeat(u.stars) }}</small>
        </span>
      </div>
    </div>
    <div class="power-versus">
      <div><small>Отряд</small><strong>{{ formatInteger(ourPower) }}</strong></div>
      <b>VS</b>
      <div><small>Противник</small><strong>{{ formatInteger(enemyPower) }}</strong></div>
      <div class="power-comparison" :class="comparison.color" role="meter" :aria-label="comparison.label" :aria-valuenow="ourPower" :aria-valuemax="Math.max(enemyPower,ourPower)" aria-valuemin="0"><span :style="{transform:'scaleX('+comparison.share/100+')'}"></span></div>
    </div>
    <div class="prep-squad">
      <div v-for="(row,index) in [[0,1],[2,3,4]]" :key="index" class="squad-row" :aria-label="index===0?'Передний ряд':'Задний ряд'">
        <button v-for="i in row" :key="i" class="squad-slot" :class="state.squad[i]?'prep-rarity-'+heroDefinition(state.squad[i]!)?.rarity:'prep-empty'"
          :disabled="busy||working" :aria-label="'Слот '+(i+1)" @click="selected=i">
          <template v-if="state.squad[i]">
            <img :src="portrait(state.squad[i]!)" :alt="heroDefinition(state.squad[i]!)?.name" loading="lazy">
            <small>Ур. {{ players.find(u=>u.id==='A-'+i)?.level??state.heroes[state.squad[i]!]!.level }}</small>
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
    <p v-if="players.length<required" class="prep-warning">Нужно героинь: {{ required }}. <button class="prep-link" @click="$emit('summon')">Призыв</button></p>
    <p v-if="cleared(chapter,stage)" class="ship-small">Повторный бой — без наград.</p>
    <div v-else-if="unlocked(chapter,stage)" class="prep-rewards" aria-label="Награда">
      <span v-for="currency in ['credits','heroXp','crystals'] as const" :key="currency"><CurrencyIcon :currency="currency" />{{ formatInteger(reward[currency]) }}</span>
      <span v-if="stage===20"><img :src="artUrl('nav-summon')" alt="">1</span>
    </div>
    <div class="prep-actions">
      <button class="ship-button prep-fight" :disabled="busy||working||!unlocked(chapter,stage)||players.length<required" @click="startFight">В бой</button>
      <button v-if="state.lastBattle" class="prep-last" @click="$emit('battle')">Последний бой</button>
    </div>
  </section>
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
  <p v-if="error||notice" role="status">{{ error||notice }}</p>
  <StoryOverlay v-if="cards[0]" :key="cards[0].key" :scene="cards[0]" @done="nextCard" />
  <StoryOverlay v-else-if="intro" :key="intro.key" :scene="intro" intro @done="finishIntro" />
</section>
</template>

<style scoped>
.campaign-polished{gap:6px;padding-bottom:100px;position:relative}
.campaign-backdrop{position:fixed;inset:0;z-index:-1;background:#0b1422;pointer-events:none}
.campaign-backdrop img{width:100%;height:100%;object-fit:cover;opacity:.35}
.campaign-backdrop::after{content:'';position:absolute;inset:0;background:linear-gradient(#0c172a55,#08111de8)}
.campaign-polished>.ship-small{font-size:.7rem;color:#c1d3e6}
.journal-button{font-size:.75rem;min-height:36px;padding:4px 10px}
.location-carousel{padding:2px 0;gap:6px}
.location-card{flex:0 0 72%;height:40px;aspect-ratio:auto;opacity:.65;transform:none}
.location-label{font-size:.75rem;padding:4px}
.campaign-polished>h3{font-size:.95rem}
.stage-strip{padding:2px 0;gap:4px}
.stage-dot{min-height:36px;min-width:34px;font-size:.7rem}.stage-dot.boss{min-width:40px}
.campaign-prep{gap:8px;padding:10px;border:1px solid #c5a35d55;border-radius:16px;background:#101e31b8;backdrop-filter:blur(5px)}
.prep-opponents{display:grid;gap:4px}
.campaign-enemies{gap:8px}
.prep-enemy{border:0;position:relative}
.campaign-enemies .prep-enemy img{width:45px;height:45px;border:2px solid var(--rarity-color,#8fa3b5);object-fit:cover}
.prep-enemy small{font-size:.6rem;white-space:nowrap}
.chapter-boss-splash{margin:0;display:flex;gap:10px;align-items:center;justify-content:center}
.chapter-boss-splash img{width:42px;height:48px;object-fit:cover;object-position:50% 20%;border-radius:7px;border:1px solid #d5b371}
.chapter-boss-splash figcaption{font-size:.85rem;color:#f1d08a}
.prep-opponents:has(.chapter-boss-splash) .prep-enemy:first-child img{width:54px;height:54px}
.power-versus{display:grid;grid-template-columns:1fr 32px 1fr;gap:4px;align-items:center;text-align:center}
.power-versus small{display:block;font-size:.65rem;color:#b1c4d7}.power-versus strong{font-size:1.35rem;font-variant-numeric:tabular-nums}
.power-versus b{font-size:.85rem;color:#e3c179}
.power-comparison{grid-column:1/-1;height:5px;border-radius:9px;overflow:hidden;background:#d56d7880}
.power-comparison span{display:block;width:100%;height:100%;transform-origin:left;background:#d7bb75}
.power-comparison.green span{background:#77d6ad}.power-comparison.red span{background:#ed7c86}
.prep-squad{display:grid;gap:6px}.squad-row{gap:12px}
.squad-slot{border:2px solid var(--rarity-color,#7895ac);border-radius:9px;width:52px;height:56px;aspect-ratio:auto;font-size:1.4rem;position:relative;box-shadow:0 2px 8px #0005}
.squad-slot img{width:100%;height:100%;object-fit:cover}
.squad-slot small{position:absolute;top:1px;left:1px;background:#08111cca;font-size:.55rem;color:white}
.prep-stars{position:absolute;bottom:0;left:0;right:0;background:#08111cca;color:#efce7b;font-size:.55rem;letter-spacing:-1px}
.prep-rarity-R{--rarity-color:#9ba9bd}.prep-rarity-SR{--rarity-color:#b78bf0}.prep-rarity-SSR{--rarity-color:#ebc56e}
.prep-bonuses{display:flex;justify-content:center;gap:4px;flex-wrap:wrap}
.bonus-badge{display:flex;align-items:center;gap:3px;padding:4px 6px;border:1px solid #b4cde044;border-radius:12px;background:#122a3b;color:#d9e9f6;font:inherit;font-size:.65rem;min-height:28px}
.bonus-badge img{width:17px;height:17px}
.prep-rewards{display:flex;justify-content:center;gap:14px;font-size:.8rem}
.prep-rewards span{display:flex;align-items:center;gap:4px}.prep-rewards img{width:21px;height:21px;object-fit:contain}
.prep-warning{font-size:.8rem;color:#efc48b;text-align:center}.prep-link{background:none;border:0;color:var(--ship-accent);font:inherit}
.prep-actions{position:fixed;z-index:20;bottom:env(safe-area-inset-bottom);left:50%;transform:translateX(-50%);width:min(calc(100% - 24px),420px);padding:8px;background:linear-gradient(transparent,#0b1422 20%);display:grid;gap:2px}
.prep-fight{height:48px;background:linear-gradient(135deg,#f5dda0,#b78b3b);color:#281d0d;font-weight:800;font-size:1.1rem;border:1px solid #f7df9f;box-shadow:0 4px 16px #0006}
.prep-fight:active{transform:scale(.985)}.prep-fight:disabled{opacity:.45}
.prep-last{border:0;background:none;color:#bdcddb;font:inherit;font-size:.7rem;min-height:28px}
.prep-overlay{position:fixed;inset:0;z-index:75;background:#020812bc;display:grid;align-items:end;justify-items:center;padding:12px}
.prep-overlay>section{max-height:85dvh;overflow:auto;width:min(100%,420px);background:var(--ship-bg);color:var(--ship-text);padding:16px}
.prep-detail{display:grid;gap:12px}
@media(prefers-reduced-motion:reduce){.prep-fight:active{transform:none}}
</style>
