<script setup lang="ts">
import { computed } from 'vue'
import { treeYear,treeStar,towerUnlocked,cabinScreenFacts,cabinsActivity,factionChestWindow,eveningCompanion,eveningIndex } from '../meta'
import type { GameDay } from '../core'
import type { GameStore,ScreenNavigation } from './use-screen-navigation'
import SeasonBanner from './SeasonBanner.vue'
import ShipPanel from './ship/ShipPanel.vue'
import TrainingPanel from './training/TrainingPanel.vue'
import ChosenChest from './ship/ChosenChest.vue'
import ShtabSummary from './ship/ShtabSummary.vue'
import { artUrl } from './ship/layout'
import { useEveningClock } from './evening/clock'
import { eveningPhrases,sleepingPhrases } from './evening/phrases'
import { availableClaims } from './ship/shtab-summary'
const props=defineProps<{game:GameStore;day:GameDay;navigation:ScreenNavigation}>()
const {page,homeNav,openHomeNav,openFactionChests,openBonus,trainingBack}=props.navigation
const {clock,phase}=useEveningClock()
const cabinMinute=computed(()=>Math.floor(clock.value.correctedNowMs/60000)*60000)
const cabinReady=computed(()=>props.game.view.state?cabinsActivity(props.game.view.state.cabins,cabinScreenFacts(props.game.view.state,props.game.view.feed,cabinMinute.value)):false)
const companion=computed(()=>props.game.view.state?eveningCompanion(props.game.view.state,clock.value.day):null)
const phrase=computed(()=>{const lines=phase.value==='sleep'?sleepingPhrases:eveningPhrases;return lines[eveningIndex(clock.value.day,lines.length,'phrase')]})
const cargoCount=computed(()=>Object.values(props.game.view.state?.inventory??{}).reduce((sum,count)=>sum+count,0))
const canClaim=computed(()=>availableClaims(props.game.view.state,props.game.view.feed))
</script>
<template>
      <SeasonBanner :day="day" :tree-visible="!!treeYear(game.view.feed?.today.day)" @tree="page='tree'" @calendar="page='season-calendar'" @chests="openFactionChests" />
      <button v-if="game.view.state&&treeStar(game.view.state.events,game.view.feed?.today.day)" class="ship-button tree-home-star" aria-label="Ёлка со звездой" @click="page='tree'">🎄⭐</button>
      <p v-if="game.view.blocked" class="ship-warning blocked-reason" role="alert">{{ game.view.notice||'Сохранение остановлено. Дождитесь восстановления доступа к сохранению.' }}</p>
      <ShipPanel class="home-ship" :class="{'with-faction-event':factionChestWindow(day),'soft-evening':phase!=='day'}" v-if="game.view.state" :day="day" :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch">
        <template #cargo>
          <button class="beyond-link" type="button" aria-label="За бортом" @click="page='beyond'"><img :src="artUrl('nav-beyond')" alt="" width="60" height="60"><small>За бортом</small></button>
          <aside v-if="phase!=='day'&&companion" class="evening-remark" aria-label="Вечер на корабле"><img :src="artUrl('hero-'+companion.id+'-face')" :alt="companion.name" width="28" height="28"><span>{{ phrase }}</span></aside>
          <button class="safe-link" type="button" aria-label="Сейф режима" @click="page='safe'"><img :src="artUrl('nav-safe')" alt="" width="60" height="60"><span v-if="game.view.state.safe.ready>0" class="safe-ready" aria-label="Есть выплата"></span></button>
          <button class="cabins-link" type="button" aria-label="Каюты" @click="page='cabins'"><img :src="artUrl('nav-cabins')" alt="" width="60" height="60"><span v-if="cabinReady" class="cabins-ready" aria-label="В каютах есть события" /></button>
          <button class="cargo-link" type="button" :aria-label="'Трюм, предметов: '+cargoCount" @click="page='cargo'">
            <img :src="artUrl('nav-cargo')" alt="" width="60" height="60"><span v-if="cargoCount" class="cargo-count">{{ cargoCount }}</span>
          </button>
        </template>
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
        <ShtabSummary :feed="game.view.feed" :state="game.view.state" @history="page='reward-history'" />
        <button class="ship-button" :disabled="game.view.busy||game.view.blocked||!canClaim" @click="game.claim()">Забрать</button>
      </section>
      <p v-if="game.view.state?.clockRollback" class="ship-warning">Обнаружен откат часов. Доход за интервал не начислен.</p>
      <p v-if="game.view.notice&&!game.view.blocked" class="ship-warning" role="status">{{ game.view.notice }}</p>
</template>
<style scoped>
.beyond-link{position:absolute;z-index:5;bottom:18px;left:14px;min-width:60px;min-height:60px;border:1px solid #9fe8ff;border-radius:50%;background:#101827;color:#9fe8ff;font-size:26px;cursor:pointer}.beyond-link small{display:block;font-size:9px}
.tree-home-star{justify-self:end;min-width:44px;min-height:44px;font-size:24px}
.cabins-ready{position:absolute;right:5px;top:6px;width:9px;height:9px;border:1px solid #d0e9ff;border-radius:50%;background:#49a9ef;box-shadow:0 0 7px #49a9ef}
.evening-remark{position:absolute;z-index:5;top:0;left:calc(50% - 82px);width:164px;min-height:36px;padding:4px;display:flex;align-items:center;gap:5px;border-radius:12px;background:#101827ee;color:#f1e2bf;font-size:10px;line-height:1.3;pointer-events:none}.evening-remark img{flex:none;border-radius:50%;object-fit:cover;border:1px solid #bca378}.evening-remark span{min-width:0;overflow-wrap:anywhere}
.home-ship :deep(.ship-space),.home-ship :deep(.ship-base),.home-ship :deep(.ship-lit),.home-ship :deep(.ship-life){transition:filter 2s ease,opacity 2s ease}
.soft-evening :deep(.ship-space){filter:brightness(.4)}.soft-evening :deep(.ship-base){filter:brightness(.65)}.soft-evening :deep(.ship-lit){filter:sepia(.6) brightness(.55)}.soft-evening :deep(.ship-life){filter:sepia(1);opacity:.35}.soft-evening :deep(.ship-garland){opacity:.35;filter:sepia(1)}
@media(prefers-reduced-motion:reduce){.home-ship :deep(.ship-space),.home-ship :deep(.ship-base),.home-ship :deep(.ship-lit),.home-ship :deep(.ship-life){transition:none}}
/* Keep ship controls and navigation above the currency bar on short screens. */
.home-ship:not(.with-faction-event) :deep(.ship-art){width:min(100%,calc((100dvh - 330px - env(safe-area-inset-top) - env(safe-area-inset-bottom))*1080/1935))}
.home-ship.with-faction-event :deep(.ship-art){width:min(100%,calc((100dvh - 360px - env(safe-area-inset-top) - env(safe-area-inset-bottom))*1080/1935))}
.home-ship .cargo-link{right:calc((100% - min(100vw - 32px,398px))/2 + 14px)}
.home-ship .cabins-link{left:calc((100% - min(100vw - 32px,398px))/2 + 14px)}
.home-ship :deep(.ship-space){left:calc((100% - min(100vw - 32px,398px))/2);width:min(100vw - 32px,398px)}

.safe-link{position:absolute;z-index:5;bottom:18px;right:14px;width:60px;height:60px;padding:0;border:0;background:transparent;cursor:pointer;filter:drop-shadow(0 3px 7px #0009)}.safe-link img{width:60px;height:60px;object-fit:contain}.safe-ready{position:absolute;top:0;right:0;width:12px;height:12px;border-radius:50%;background:#eac66a}
.home-ship .safe-link{right:calc((100% - min(100vw - 32px,398px))/2 + 14px)}
.cabins-link {position:absolute;z-index:5;top:18px;left:14px;width:60px;height:60px;border:0;padding:0;background:transparent;cursor:pointer;filter:drop-shadow(0 3px 7px #0009)}
.cabins-link img {width:60px;height:60px;object-fit:contain}
.cargo-link {position:absolute;z-index:5;top:18px;right:14px;width:60px;height:60px;border:0;padding:0;background:transparent;cursor:pointer;filter:drop-shadow(0 3px 7px #0009)}
.cargo-link img {width:60px;height:60px;object-fit:contain}
.cargo-count {position:absolute;top:-3px;right:-3px;min-width:20px;padding:2px 5px;border-radius:12px;background:#eac66a;color:#171100;font-size:12px;font-weight:700}

:global(.winter-theme .home-nav-tile) {border:1px solid var(--ship-accent);box-shadow:0 0 12px #efd08033}
.home-nav { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:6px; }
.home-nav .home-nav-tile { display:grid; justify-items:center; align-content:center; gap:4px; min-width:0; min-height:84px; padding:6px 0; font-size:11px; line-height:1.15; text-align:center; }
.home-nav-tile img { width:clamp(40px,12vw,56px); height:clamp(40px,12vw,56px); object-fit:contain; }
.home-nav-tile span {max-width:100%;font-size:10px;white-space:nowrap}.home-nav-tile small{font-size:9px}
</style>
