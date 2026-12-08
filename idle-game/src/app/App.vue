<script setup lang="ts">
import SeasonSnow from './SeasonSnow.vue'
import { activeSeason } from '../meta'
import SandboxPanel from './SandboxPanel.vue'
import StoryOverlay from './campaign/StoryOverlay.vue'
import { onMounted,onBeforeUnmount,ref,watch,computed } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useGameStore } from './store'
import { useScreenNavigation } from './use-screen-navigation'
import GameScreens from './GameScreens.vue'
import CurrencyBar from './ship/CurrencyBar.vue'
import { artUrl } from './ship/layout'
import { systemClock } from '../infra'
import { trainingClock } from './training/clock'
const { needRefresh,updateServiceWorker }=useRegisterSW()
const game=useGameStore()
const cargoCount=computed(()=>Object.values(game.view.state?.inventory??{}).reduce((sum,count)=>sum+count,0))
const rewardToast=ref('')
let toastTimer:ReturnType<typeof globalThis.setTimeout>|undefined
watch(()=>game.view.rewardToast,toast=>{
  globalThis.clearTimeout(toastTimer)
  rewardToast.value=toast?.message??''
  if(toast)toastTimer=globalThis.setTimeout(()=>{rewardToast.value=''},6000)
})
const now=ref(systemClock.nowMs())
const day=computed(()=>game.view.sandboxDay??trainingClock(now.value,game.serverOffsetMs,game.view.feed).day)
const winter=computed(()=>activeSeason(day.value).id==='new-year')
const navigation=useScreenNavigation(game,day)
const {page,focusedBoard,currenciesVisible,openBonus,showBossPreview,previewBoss}=navigation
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
    <GameScreens v-else :game="game" :day="day" :navigation="navigation" />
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
.home-header { display:flex; align-items:center; gap:10px; }

.home-header h1 {flex:1}
.cargo-link {position:relative;flex:none;border:0;padding:0;width:44px;height:44px;background:transparent;color:inherit}
.cargo-link img {object-fit:contain}
.cargo-count {position:absolute;top:-4px;right:-4px;min-width:18px;padding:2px 4px;border-radius:12px;background:#eac66a;color:#171100;font-size:11px}
.hq-link img { object-fit:contain; }
.game-notifications { position:fixed; left:12px; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); z-index:40; margin:auto; max-width:420px; display:grid; gap:8px; pointer-events:none; }
.with-currencies .game-notifications { bottom:calc(var(--currency-bar-height) + env(safe-area-inset-bottom) + 12px); }
.game-notifications > aside { pointer-events:auto; }
.game-reward-toast { margin:0; padding:12px; display:flex; align-items:center; justify-content:space-between; gap:12px; background:var(--ship-bg); color:inherit; border:1px solid #eac66a; border-radius:12px; box-shadow:0 4px 20px #0008; }
.game-reward-toast button { color:inherit; background:transparent; border:0; font-size:1.4rem; cursor:pointer; }
</style>
