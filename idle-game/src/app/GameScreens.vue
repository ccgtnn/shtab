<script setup lang="ts">
import { lazyScreen } from './lazy-screen'
import type { GameDay } from '../core'
import type { GameStore,ScreenNavigation } from './use-screen-navigation'
import { computed } from 'vue'
import { useEveningClock } from './evening/clock'
import { artUrl } from './ship/layout'
import { economyConfig,cabinScreenFacts,isSummonOnly,loadBeyondScreen } from '../meta'
import { availableGames } from '../meta'
import { gameIcons } from './brain/game-icons'
import { gameNames,rankLabel } from './training/labels'
import { rankIcon } from './brain/rank-icons'
import { profileArt } from './profile/profile-art'
import ScreenHeader from './ScreenHeader.vue'
import StoryOverlay from './campaign/StoryOverlay.vue'
import TrainingPanel from './training/TrainingPanel.vue'
import HomeScreen from './HomeScreen.vue'
const props=defineProps<{game:GameStore;day:GameDay;navigation:ScreenNavigation}>()
const {page,summonTab,summonBack,trainingBack,battleBack,boardBattle,bonusBoard,boardRun,openBoardBattle,closeBoardBattle,openBonus,closeBonus,story,storyEnding,finishStoryEnding,closeBattle}=props.navigation
const StroopView=lazyScreen(()=>import('./brain/StroopView.vue'))
const MemoryView=lazyScreen(()=>import('./brain/MemoryView.vue'))
const HiddenRuleView=lazyScreen(()=>import('./brain/HiddenRuleView.vue'))
const NavigatorRoute=lazyScreen(()=>import('./brain/NavigatorRoute.vue'))
const NbackView=lazyScreen(()=>import('./brain/NbackView.vue'))
const TowerView=lazyScreen(()=>import('./brain/TowerView.vue'))
const RewardHistory=lazyScreen(()=>import('./rewards/RewardHistory.vue'))
const ProfileView=lazyScreen(()=>import('./profile/ProfileRoute.vue'))
const BonusBoardView=lazyScreen(()=>import('./rift/BonusBoardView.vue'))
const TrainingView=lazyScreen(()=>import('./training/TrainingView.vue'))
const RiftTower=lazyScreen(()=>import('./rift/RiftTower.vue'))
const TowerBoardBattle=lazyScreen(()=>import('./rift/TowerBoardBattle.vue'))
const BeyondView=lazyScreen(loadBeyondScreen)
const CabinsView=lazyScreen(()=>import('../../../idle-game-cabins/src/ui'))
const {clock,phase}=useEveningClock()
const cabinMinute=computed(()=>Math.floor(clock.value.correctedNowMs/60000)*60000)
const cabinFacts=computed(()=>props.game.view.state?cabinScreenFacts(props.game.view.state,props.game.view.feed,cabinMinute.value):undefined)
const cabinHeroes=computed(()=>economyConfig.heroes.catalog.filter(hero=>!isSummonOnly(hero.id)).map(hero=>({...hero,owned:!!props.game.view.state?.heroes[hero.id]})))
const CargoView=lazyScreen(()=>import('./cargo/CargoView.vue'))
const TreeScreen=lazyScreen(()=>import('./TreeScreen.vue'))
const SeasonCalendar=lazyScreen(()=>import('./SeasonCalendar.vue'))
const CrewView=lazyScreen(()=>import('./crew/CrewView.vue'))
const SafeView=lazyScreen(()=>import('./safe/SafeView.vue'))
const SummonView=lazyScreen(()=>import('./summon/SummonView.vue'))
const CampaignView=lazyScreen(()=>import('./campaign/CampaignView.vue'))
const BattleView=lazyScreen(()=>import('./campaign/BattleView.vue'))
</script>
<template>
    <template v-if="page==='brain'">
      <ScreenHeader title="Тренажёры" @back="page='home'" />
      <section class="ship-placeholder"><p class="ship-small">Тренажёр внимания и памяти, не тест IQ</p><button class="ship-button profile-button" aria-label="Профиль" :disabled="!game.view.state" @click="page='profile'"><img :src="profileArt.icon" width="32" height="32" alt="">Профиль</button></section>
      <button v-for="id in availableGames" :key="id" class="ship-button trainer-list-item" :disabled="!game.view.state||game.view.blocked" @click="page=id">
        <span v-if="id==='navigator'" class="navigator-icon" aria-hidden="true">🧭</span><img v-else :src="gameIcons[id]" width="48" height="48" decoding="async" alt="">
        <span><strong>{{ gameNames[id] }}</strong><span class="ship-small trainer-rank"><img :src="rankIcon(game.view.state?.brain[id]?.rank ?? 1)" width="24" height="24" alt=""> {{ rankLabel(game.view.state?.brain[id]?.rank ?? 1) }} · ранг {{ game.view.state?.brain[id]?.rank ?? 1 }} · сложность {{ game.view.state?.brain[id]?.difficulty ?? 10 }}</span></span>
      </button>
    </template>
    <RewardHistory v-else-if="page==='reward-history'&&game.view.state" :log="game.view.state.rewardLog" :today="day" @back="page='home'" />
    <TreeScreen v-else-if="page==='tree'&&game.view.state" :state="game.view.state" :feed="game.view.feed" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="page='home'" />
    <SeasonCalendar v-else-if="page==='season-calendar'&&game.view.state" :state="game.view.state" :day="day" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @tree="page='tree'" @back="page='home'" />
    <BeyondView v-else-if="page==='beyond'" :art-url="artUrl" :max-reached-chapter="game.view.state?.maxReachedChapter??1" @back="page='home'" />
    <CabinsView v-else-if="page==='cabins'&&game.view.state" :cabins="game.view.state.cabins" :facts="cabinFacts" :heroes="cabinHeroes" :art-url="artUrl" :phase="phase" :night-day="clock.day" :busy="game.view.busy||game.view.blocked" :dispatch="(action:unknown)=>game.dispatch({type:'cabins',action})" @back="page='home'" />
    <CargoView v-else-if="page==='cargo'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" @back="page='home'" />
    <SafeView v-else-if="page==='safe'&&game.view.state" :state="game.view.state" :feed="game.view.feed" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="page='home'" />
    <CrewView v-else-if="page==='crew'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="page='home'" @summon="summonTab='summon';summonBack='crew';page='summon'" />
    <SummonView v-else-if="page==='summon'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" :day="day" :initial-tab="summonTab" @back="page=summonBack" />
    <StoryOverlay v-else-if="page==='campaign'&&storyEnding[0]" :key="storyEnding[0].key" :scene="storyEnding[0]" @done="finishStoryEnding" />
    <CampaignView v-else-if="page==='campaign'&&game.view.state" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :notice="game.view.notice" :story="story" @back="page='home'" @summon="summonTab='summon';summonBack='campaign';page='summon'" @battle="battleBack='campaign';page='battle'" :day="day" @training="page='training-hub'" />
    <RiftTower :notice="game.view.notice" v-else-if="page==='rift'&&game.view.state" :state="game.view.state" :day="day" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" :open-board="openBoardBattle" @back="page='home'" @battle="battleBack='rift';page='battle'" />
    <TowerBoardBattle v-else-if="page==='rift-board'&&boardBattle" :key="boardRun" v-bind="boardBattle" :cabins="game.view.state?.cabins" :cabin-facts="cabinFacts" :submit="game.submitTowerBoard" @back="closeBoardBattle" @again="openBoardBattle() || closeBoardBattle()" />
    <BattleView v-else-if="page==='battle'&&game.view.state?.lastBattle" :state="game.view.state" :receipt="game.view.state.lastBattle" :cabin-facts="cabinFacts" :tower="battleBack==='rift'" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" @back="closeBattle" />
    <ProfileView v-else-if="page==='profile'" @back="page='brain'" />
    <StroopView v-else-if="page==='stroop'" @back="page='brain'" />
    <MemoryView v-else-if="page==='memory'" @back="page='brain'" />
    <HiddenRuleView v-else-if="page==='hiddenrule'" @back="page='brain'" />
    <NavigatorRoute v-else-if="page==='navigator'" @back="page='brain'" />
    <NbackView v-else-if="page==='nback'" @back="page='brain'" />
    <TowerView v-else-if="page==='tower'" @back="page='brain'" />
    <BonusBoardView v-else-if="page==='bonus-board'&&bonusBoard" v-bind="bonusBoard" :current-day="day" :submit="game.submitBonusBoard" @back="closeBonus" />
    <TrainingView v-else-if="page==='training'" :day="day" @back="page=trainingBack" @bonus="openBonus" />
    <template v-else-if="page==='training-hub'"><ScreenHeader title="Тренировка дня" @back="page='campaign'" /><TrainingPanel hide-title @bonus="openBonus" @open="trainingBack='training-hub';page='training'" /></template>
    <HomeScreen v-else :game="game" :day="day" :navigation="navigation" />
</template>
