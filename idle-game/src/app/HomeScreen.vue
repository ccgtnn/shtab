<script setup lang="ts">
import { computed } from 'vue'
import { towerUnlocked } from '../meta'
import type { GameDay } from '../core'
import type { GameStore,ScreenNavigation } from './use-screen-navigation'
import SeasonBanner from './SeasonBanner.vue'
import ShipPanel from './ship/ShipPanel.vue'
import TrainingPanel from './training/TrainingPanel.vue'
import ChosenChest from './ship/ChosenChest.vue'
import ShtabSummary from './ship/ShtabSummary.vue'
import { availableClaims } from './ship/shtab-summary'
const props=defineProps<{game:GameStore;day:GameDay;navigation:ScreenNavigation}>()
const {page,homeNav,openHomeNav,openBonus,trainingBack}=props.navigation
const canClaim=computed(()=>availableClaims(props.game.view.state,props.game.view.feed))
</script>
<template>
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
<style scoped>
:global(.winter-theme) .home-nav-tile {border:1px solid var(--ship-accent);box-shadow:0 0 12px #efd08033}
.home-nav { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:6px; }
.home-nav .home-nav-tile { display:grid; justify-items:center; align-content:center; gap:4px; min-width:0; min-height:84px; padding:6px 0; font-size:11px; line-height:1.15; text-align:center; }
.home-nav-tile img { width:clamp(40px,12vw,56px); height:clamp(40px,12vw,56px); object-fit:contain; }
.home-nav-tile span {max-width:100%;font-size:10px;white-space:nowrap}.home-nav-tile small{font-size:9px}
</style>
