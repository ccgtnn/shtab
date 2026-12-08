<script setup lang="ts">
import SeasonBanner from './SeasonBanner.vue'
import SeasonSnow from './SeasonSnow.vue'
import { activeSeason } from '../meta'
import SandboxPanel from './SandboxPanel.vue'
import { createStorySession,type StorySession } from './campaign/story-session'
import StoryOverlay from './campaign/StoryOverlay.vue'
import { bonusBoardAvailable,chapterStory,prepareTowerBattle,towerUnlocked,trainingZones,type TrainingZone,type StoryScene } from '../meta'
import ScreenHeader from './ScreenHeader.vue'
import { onMounted, onBeforeUnmount, defineAsyncComponent, ref, shallowRef, watch, computed } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useGameStore } from './store'
import CurrencyBar from './ship/CurrencyBar.vue'
import ShipPanel from './ship/ShipPanel.vue'
import { artUrl } from './ship/layout'
import { availableClaims } from './ship/shtab-summary'
import ShtabSummary from './ship/ShtabSummary.vue'
import ChosenChest from './ship/ChosenChest.vue'
import TrainingPanel from './training/TrainingPanel.vue'
import { gameIcons } from './brain/game-icons'
import { availableGames } from '../meta'
import { gameNames, rankLabel } from './training/labels'
import { rankIcon } from './brain/rank-icons'
import { profileArt } from './profile/profile-art'
import { systemClock } from '../infra'
import { trainingClock } from './training/clock'
const { needRefresh, updateServiceWorker } = useRegisterSW()
const game=useGameStore()
const StroopView=defineAsyncComponent(()=>import('./brain/StroopView.vue'))
const MemoryView=defineAsyncComponent(()=>import('./brain/MemoryView.vue'))
const HiddenRuleView=defineAsyncComponent(()=>import('./brain/HiddenRuleView.vue'))
const NbackView=defineAsyncComponent(()=>import('./brain/NbackView.vue'))
const TowerView=defineAsyncComponent(()=>import('./brain/TowerView.vue'))
const ProfileView=defineAsyncComponent(()=>import('./profile/ProfileRoute.vue'))
const BonusBoardView=defineAsyncComponent(()=>import('./rift/BonusBoardView.vue'))
const TrainingView=defineAsyncComponent(()=>import('./training/TrainingView.vue'))
const RiftTower=defineAsyncComponent(()=>import('./rift/RiftTower.vue'))
const TowerBoardBattle=defineAsyncComponent(()=>import('./rift/TowerBoardBattle.vue'))
const CargoView=defineAsyncComponent(()=>import('./cargo/CargoView.vue'))
const canClaim=computed(()=>availableClaims(game.view.state,game.view.feed))
const cargoCount=computed(()=>Object.values(game.view.state?.inventory??{}).reduce((sum,count)=>sum+count,0))
const SeasonCalendar=defineAsyncComponent(()=>import('./SeasonCalendar.vue'))
const CrewView=defineAsyncComponent(()=>import('./crew/CrewView.vue'))
const SummonView=defineAsyncComponent(()=>import('./summon/SummonView.vue'))
const CampaignView=defineAsyncComponent(()=>import('./campaign/CampaignView.vue'))
const BattleView=defineAsyncComponent(()=>import('./campaign/BattleView.vue'))
const rewardToast=ref('')
let toastTimer:ReturnType<typeof globalThis.setTimeout>|undefined
watch(()=>game.view.rewardToast,toast=>{
  globalThis.clearTimeout(toastTimer)
  rewardToast.value=toast?.message??''
  if(toast)toastTimer=globalThis.setTimeout(()=>{rewardToast.value=''},6000)
})
const summonBack=ref<'home'|'crew'|'campaign'>('home')
const trainingBack=ref<'home'|'training-hub'>('home')
const now=ref(systemClock.nowMs())
const day=computed(()=>game.view.sandboxDay??trainingClock(now.value,game.serverOffsetMs,game.view.feed).day)
const winter=computed(()=>activeSeason(day.value).id==='new-year')
const page=ref<'home'|'brain'|'stroop'|'memory'|'hiddenrule'|'nback'|'tower'|'training'|'profile'|'crew'|'summon'|'campaign'|'battle'|'training-hub'|'rift'|'rift-board'|'bonus-board'|'cargo'|'season-calendar'>('home')
const boardBattle=shallowRef<{floor:number;day:typeof day.value;prepared:NonNullable<ReturnType<typeof prepareTowerBattle>>}|null>(null)
const bonusBoard=shallowRef<{zone:TrainingZone;day:typeof day.value;chapter:number;seed:number}|null>(null)
const bonusBack=ref<typeof page.value>('home')
const boardRun=ref(0)
const focusedBoard=computed(()=>page.value==='rift-board'||page.value==='bonus-board')
const currenciesVisible=computed(()=>game.auth==='signed-in'&&game.view.state&&!focusedBoard.value&&page.value!=='campaign'&&!(page.value==='battle'&&battleBack.value==='rift'))
function openBoardBattle(){
  const state=game.view.state
  if(!state)return false
  const floor=state.towerFloor+1
  const prepared=prepareTowerBattle(state,floor,day.value)
  if(!prepared)return false
  boardBattle.value={floor,day:day.value,prepared}
  boardRun.value++
  page.value='rift-board'
  return true
}
function closeBoardBattle(){
  page.value='rift'
  boardBattle.value=null
}
function openBonus(zone?:TrainingZone){
  const state=game.view.state
  if(!state||game.view.blocked)return
  const selected=zone??trainingZones.find(item=>bonusBoardAvailable(state,day.value,item,game.sandbox))
  if(!selected||!bonusBoardAvailable(state,day.value,selected,game.sandbox))return
  bonusBack.value=page.value
  bonusBoard.value={zone:selected,day:day.value,chapter:state.maxReachedChapter,seed:state.sessionSeed}
  page.value='bonus-board'
}
function closeBonus(){
  page.value=bonusBack.value
  bonusBoard.value=null
}
const battleBack=ref<'campaign'|'rift'>('campaign')
const story=shallowRef<StorySession>()
const storyEnding=ref<StoryScene[]>([])
const previewBoss=ref<StoryScene|null>(null)
let storyOwner:string|null=null
watch([()=>game.storyOwner,()=>game.view.state?.campaign.chapter],([owner,chapter])=>{
  if(!owner||!chapter){
    story.value=undefined
    storyOwner=null
    storyEnding.value=[]
    previewBoss.value=null
  }else if(owner!==storyOwner){
    storyOwner=owner
    storyEnding.value=[]
    previewBoss.value=null
    story.value=createStorySession(owner,game.sandbox,chapter)
  }
},{immediate:true})
function showBossPreview(chapter:number){
  if(game.sandbox&&game.view.state&&Number.isInteger(chapter)&&chapter>=1&&chapter<=20)
    previewBoss.value=chapterStory(chapter).find(scene=>scene.kind==='boss')??null
}
function closeBattle(results:boolean){
  const receipt=game.view.state?.lastBattle
  const session=story.value
  if(results&&session&&battleBack.value==='campaign'&&receipt?.firstClear&&receipt.stage===20){
    storyEnding.value=chapterStory(receipt.chapter).filter(scene=>
      (scene.kind==='victory'||scene.kind==='epilogue')&&!session.has(scene))
  }
  page.value=battleBack.value
}
function finishStoryEnding(){
  const scene=storyEnding.value[0]
  if(scene)story.value?.mark(scene)
  storyEnding.value=storyEnding.value.slice(1)
}
const homeNav=[
  {page:'campaign',label:'Кампания',icon:artUrl('nav-campaign')},
  {page:'crew',label:'Экипаж',icon:artUrl('nav-crew')},
  {page:'summon',label:'Призыв',icon:artUrl('nav-summon')},
  {page:'brain',label:'Тренажёры',icon:gameIcons.memory},
  {page:'rift',label:'Башня',icon:artUrl('nav-tower')},
] as const
function openHomeNav(target:(typeof homeNav)[number]['page']){
  if(target==='rift'&&game.view.state&&!towerUnlocked(game.view.state))return
  if(!game.view.state||(target==='brain'&&game.view.blocked))return
  if(target==='summon')summonBack.value='home'
  page.value=target
}
watch(()=>game.auth, auth=>{if(auth!=='signed-in'){page.value='home';boardBattle.value=null;bonusBoard.value=null}})
watch(()=>game.view.state,state=>{if(!state&&focusedBoard.value){page.value='home';boardBattle.value=null;bonusBoard.value=null}},{flush:'sync'})
let dayTimer:ReturnType<typeof globalThis.setInterval>
let timer: ReturnType<typeof globalThis.setInterval>
const sync=()=>{void game.sync()}
const visible=()=>{now.value=systemClock.nowMs();if(document.visibilityState==='visible')sync()}
onMounted(()=>{
  void game.start()
  globalThis.addEventListener('online',sync)
  document.addEventListener('visibilitychange',visible)
  timer=globalThis.setInterval(visible,60_000)
  dayTimer=globalThis.setInterval(()=>{now.value=systemClock.nowMs()},1000)
})
onBeforeUnmount(()=>{
  globalThis.removeEventListener('online',sync)
  document.removeEventListener('visibilitychange',visible)
  globalThis.clearTimeout(toastTimer)
  globalThis.clearInterval(timer);globalThis.clearInterval(dayTimer);game.stop()
})
</script>
<template>
  <SandboxPanel v-if="game.sandbox&&!focusedBoard" :dispatch="game.dispatch" :set-day="game.setSandboxDay" @bonus="openBonus()" @boss="showBossPreview" />
  <StoryOverlay v-if="previewBoss" :key="previewBoss.key" :scene="previewBoss" intro @done="previewBoss=null" />
  <SeasonSnow v-if="winter&&game.auth==='signed-in'" />
  <main class="ship-shell" :class="{'in-sandbox':game.sandbox&&!focusedBoard,'winter-theme':winter,'with-currencies':currenciesVisible,'with-campaign':page==='campaign'}">
    <header v-if="page==='home'||game.auth!=='signed-in'" :class="{'home-header':page==='home'&&game.auth==='signed-in'}">
      <a v-if="page==='home'&&game.auth==='signed-in'" class="hq-link" href="/shtab/" aria-label="Вернуться в Штаб"><img :src="artUrl('nav-hq')" alt="" width="36" height="36"></a>
      <h1>Cognitive Ship RPG</h1>
      <button v-if="page==='home'&&game.auth==='signed-in'" class="cargo-link" type="button" aria-label="Трюм" :disabled="!game.view.state" @click="page='cargo'">
        <img :src="artUrl('nav-cargo')" alt="" width="44" height="44"><span v-if="cargoCount" class="cargo-count">{{ cargoCount }}</span>
      </button>
    </header>
    <section v-if="game.auth==='signed-out'" class="ship-placeholder">
      <h2>Войдите в Штаб</h2><a class="ship-button" href="/shtab/">Открыть Штаб</a>
    </section>
    <section v-else-if="game.auth==='loading'" class="ship-placeholder" role="status">
      <p>{{ game.authSlow?'Связь медленная':'Загрузка…' }}</p>
      <button v-if="game.authSlow" class="ship-button" @click="game.start()">Повторить</button>
    </section>
    <section v-else-if="game.auth==='error'" class="ship-placeholder">
      <p>{{ game.view.notice }}</p><button class="ship-button" @click="game.start()">Повторить</button>
      <a class="ship-button" href="/shtab/">Открыть Штаб</a>
    </section>
    <template v-else-if="page==='brain'">
      <ScreenHeader title="Тренажёры" @back="page='home'" />
      <section class="ship-placeholder"><p class="ship-small">Тренажёр внимания и памяти, не тест IQ</p><button class="ship-button profile-button" aria-label="Профиль" :disabled="!game.view.state" @click="page='profile'"><img :src="profileArt.icon" width="32" height="32" alt="">Профиль</button></section>
      <button v-for="id in availableGames" :key="id" class="ship-button trainer-list-item" :disabled="!game.view.state||game.view.blocked" @click="page=id">
        <img :src="gameIcons[id]" width="48" height="48" decoding="async" alt="">
        <span><strong>{{ gameNames[id] }}</strong><span class="ship-small trainer-rank"><img :src="rankIcon(game.view.state?.brain[id]?.rank ?? 1)" width="24" height="24" alt=""> {{ rankLabel(game.view.state?.brain[id]?.rank ?? 1) }} · ранг {{ game.view.state?.brain[id]?.rank ?? 1 }} · сложность {{ game.view.state?.brain[id]?.difficulty ?? 10 }}</span></span>
      </button>
    </template>
    <SeasonCalendar v-else-if="page==='season-calendar'&&game.view.state" :state="game.view.state" :day="day" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="page='home'" />
    <CargoView v-else-if="page==='cargo'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" @back="page='home'" />
    <CrewView v-else-if="page==='crew'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="page='home'" @summon="summonBack='crew';page='summon'" />
    <SummonView v-else-if="page==='summon'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" @back="page=summonBack" />
    <StoryOverlay v-else-if="page==='campaign'&&storyEnding[0]" :key="storyEnding[0].key" :scene="storyEnding[0]" @done="finishStoryEnding" />
    <CampaignView v-else-if="page==='campaign'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" :story="story" @back="page='home'" @summon="summonBack='campaign';page='summon'" @battle="battleBack='campaign';page='battle'" :day="day" @training="page='training-hub'" />
    <RiftTower :notice="game.view.notice" v-else-if="page==='rift'&&game.view.state" :state="game.view.state" :day="day" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :open-board="openBoardBattle" @back="page='home'" @battle="battleBack='rift';page='battle'" />
    <TowerBoardBattle v-else-if="page==='rift-board'&&boardBattle" :key="boardRun" v-bind="boardBattle" :submit="game.submitTowerBoard" @back="closeBoardBattle" @again="openBoardBattle() || closeBoardBattle()" />
    <BattleView v-else-if="page==='battle'&&game.view.state?.lastBattle" :state="game.view.state" :receipt="game.view.state.lastBattle" :tower="battleBack==='rift'" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="closeBattle" />
    <ProfileView v-else-if="page==='profile'" @back="page='brain'" />
    <StroopView v-else-if="page==='stroop'" @back="page='brain'" />
    <MemoryView v-else-if="page==='memory'" @back="page='brain'" />
    <HiddenRuleView v-else-if="page==='hiddenrule'" @back="page='brain'" />
    <NbackView v-else-if="page==='nback'" @back="page='brain'" />
    <TowerView v-else-if="page==='tower'" @back="page='brain'" />
    <BonusBoardView v-else-if="page==='bonus-board'&&bonusBoard" v-bind="bonusBoard" :current-day="day" :submit="game.submitBonusBoard" @back="closeBonus" />
    <TrainingView v-else-if="page==='training'" :day="day" @back="page=trainingBack" @bonus="openBonus" />
    <template v-else-if="page==='training-hub'"><ScreenHeader title="Тренировка дня" @back="page='campaign'" /><TrainingPanel hide-title @bonus="openBonus" @open="trainingBack='training-hub';page='training'" /></template>
    <template v-else>
      <SeasonBanner :day="day" @calendar="page='season-calendar'" />
      <p class="ship-status" role="status">{{ game.view.offline ? 'Нет сети' : game.view.pending ? 'Ожидает отправки ('+game.view.pending+')' : game.view.busy ? 'Синхронизация…' : game.view.blocked ? 'Сохранение недоступно' : 'Синхронизировано' }}</p>
      <ShipPanel v-if="game.view.state" :day="day" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch">
        <template #navigation>
      <nav class="home-nav" aria-label="Разделы корабля">
        <button v-for="item in homeNav" :key="item.page" class="ship-button home-nav-tile" type="button" :disabled="!game.view.state||(item.page==='brain'&&game.view.blocked)||(item.page==='rift'&&game.view.state&&!towerUnlocked(game.view.state))" @click="openHomeNav(item.page)">
          <img :src="item.icon" alt="" width="64" height="64">
          <span>{{ item.label }}</span><small v-if="item.page==='rift'&&game.view.state&&!towerUnlocked(game.view.state)">Глава 10</small>
        </button>
      </nav>
        </template>
      </ShipPanel>
      <TrainingPanel @bonus="openBonus" @open="trainingBack='home';page='training'" />
      <ChosenChest v-if="game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" />
      <section class="ship-placeholder ship-home-card shtab-card">
        <ShtabSummary :feed="game.view.feed" :state="game.view.state" />
        <button class="ship-button" :disabled="game.view.busy||game.view.blocked||!canClaim" @click="game.claim()">Забрать</button>
      </section>
      <p v-if="game.view.state?.clockRollback" class="ship-warning">Обнаружен откат часов. Доход за интервал не начислен.</p>
      <p v-if="game.view.notice" class="ship-warning" role="status">{{ game.view.notice }}</p>
    </template>
    <CurrencyBar v-if="currenciesVisible&&game.view.state" :balances="game.view.state.balances" />
    <div v-if="rewardToast||needRefresh" class="game-notifications">
    <aside v-if="rewardToast" class="game-reward-toast" role="status">
      <span>{{ rewardToast }}</span><button type="button" aria-label="Закрыть уведомление" @click="rewardToast=''">×</button>
    </aside>
    <aside v-if="needRefresh" class="ship-update" role="status">
      <p>Доступно обновление</p>
      <button type="button" @click="updateServiceWorker(true)">Обновить</button>
    </aside>
    </div>
  </main>
</template>

<style scoped>
.ship-shell {isolation:isolate}
.ship-shell.with-campaign{padding:0;gap:0}
.ship-shell.with-campaign.in-sandbox{padding-top:calc(24px + env(safe-area-inset-top))}
.ship-shell.with-campaign.in-sandbox :deep(.campaign-polished){height:calc(100dvh - 24px - env(safe-area-inset-top));padding-top:0}
.ship-shell.in-sandbox {padding-top:calc(24px + env(safe-area-inset-top) + var(--ship-space))}
.winter-theme {--ship-bg:#102333;--ship-accent:#efd080;--ship-text:#e4f5ff;color:var(--ship-text)}
.winter-theme .home-nav-tile {border:1px solid var(--ship-accent);box-shadow:0 0 12px #efd08033}
.home-header { display:flex; align-items:center; gap:10px; }

.home-header h1 {flex:1}
.cargo-link {position:relative;flex:none;border:0;padding:0;width:44px;height:44px;background:transparent;color:inherit}
.cargo-link img {object-fit:contain}
.cargo-count {position:absolute;top:-4px;right:-4px;min-width:18px;padding:2px 4px;border-radius:12px;background:#eac66a;color:#171100;font-size:11px}
.hq-link img { object-fit:contain; }
.home-nav { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:6px; }
.home-nav .home-nav-tile { display:grid; justify-items:center; align-content:center; gap:4px; min-width:0; min-height:84px; padding:6px 0; font-size:11px; line-height:1.15; text-align:center; }
.home-nav-tile img { width:clamp(40px,12vw,56px); height:clamp(40px,12vw,56px); object-fit:contain; }
.home-nav-tile span {max-width:100%;font-size:10px;white-space:nowrap}.home-nav-tile small{font-size:9px}
.game-notifications { position:fixed; left:12px; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); z-index:40; margin:auto; max-width:420px; display:grid; gap:8px; pointer-events:none; }
.with-currencies .game-notifications { bottom:calc(var(--currency-bar-height) + env(safe-area-inset-bottom) + 12px); }
.game-notifications > aside { pointer-events:auto; }
.game-reward-toast { margin:0; padding:12px; display:flex; align-items:center; justify-content:space-between; gap:12px; background:var(--ship-bg); color:inherit; border:1px solid #eac66a; border-radius:12px; box-shadow:0 4px 20px #0008; }
.game-reward-toast button { color:inherit; background:transparent; border:0; font-size:1.4rem; cursor:pointer; }
</style>
