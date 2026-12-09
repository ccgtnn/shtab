<script setup lang="ts">
import { battleBarkSessionKey } from './campaign/use-battle-bark'
import { createScreenRefresh,screenRecoveryKey } from './screen-recovery'
import { useSafeSettle } from './use-safe-settle'
import SeasonSnow from './SeasonSnow.vue'
import { activeSeason } from '../meta'
import SandboxPanel from './SandboxPanel.vue'
import StoryOverlay from './campaign/StoryOverlay.vue'
import { onMounted,onBeforeUnmount,ref,watch,computed,provide,unref } from 'vue'
import { usePwaUpdates,pwaUpdateKey } from './pwa-updates'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useGameStore } from './store'
import { useScreenNavigation } from './use-screen-navigation'
import GameScreens from './GameScreens.vue'
import SyncStatus from './SyncStatus.vue'
import UpdatePrompt from './UpdatePrompt.vue'
import CurrencyBar from './ship/CurrencyBar.vue'
import { artUrl } from './ship/layout'
import { systemClock } from '../infra'
import { gameClockKey } from './evening/clock'
import { trainingClock } from './training/clock'
let swRegistration:globalThis.ServiceWorkerRegistration|undefined
const updates=usePwaUpdates(()=>swRegistration)
const { needRefresh,updateServiceWorker }=useRegisterSW({onRegisteredSW(_url,registration){swRegistration=registration;void updates.checkForUpdate()}})
const game=useGameStore()
useSafeSettle(game)
const updateDismissed=ref(false),updating=ref(false)
function checkForUpdate(manual=false){
 if(manual)updateDismissed.value=false
 const promise=updates.checkForUpdate(manual)
 void promise.then(()=>{if(swRegistration?.waiting)needRefresh.value=true})
 return promise
}
provide(pwaUpdateKey,{...updates,checkForUpdate,hasUpdate:computed(()=>unref(needRefresh))})
watch(()=>game.successfulSyncs,()=>{void checkForUpdate()})
function manualSync(){void checkForUpdate(true);void game.sync()}
async function installUpdate(){
 if(updating.value)return
 updating.value=true
 try{await updateServiceWorker(true)}finally{updating.value=false}
}
const actionError=ref('')
let errorTimer:ReturnType<typeof globalThis.setTimeout>|undefined
watch(()=>game.view.actionError,error=>{
 globalThis.clearTimeout(errorTimer)
 actionError.value=error?.message??''
 if(error)errorTimer=globalThis.setTimeout(()=>{actionError.value=''},4000)
})
const rewardToast=ref('')
let toastTimer:ReturnType<typeof globalThis.setTimeout>|undefined
watch(()=>game.view.rewardToast,toast=>{
  globalThis.clearTimeout(toastTimer)
  rewardToast.value=toast?.message??''
  if(toast)toastTimer=globalThis.setTimeout(()=>{rewardToast.value=''},6000)
})
provide(battleBarkSessionKey,game.battleBark)
const now=ref(systemClock.nowMs())
const clock=computed(()=>trainingClock(now.value,game.serverOffsetMs,game.view.feed,game.view.sandboxDay))
provide(gameClockKey,clock)
const day=computed(()=>clock.value.day)
const winter=computed(()=>activeSeason(day.value).id==='new-year')
const navigation=useScreenNavigation(game,day)
const {page,focusedBoard,currenciesVisible,openBonus,showBossPreview,previewBoss}=navigation
provide(screenRecoveryKey,{home:()=>{page.value='home'},refresh:createScreenRefresh(()=>swRegistration,()=>updateServiceWorker(true),()=>globalThis.location.reload())})
let dayTimer:ReturnType<typeof globalThis.setInterval>
let timer: ReturnType<typeof globalThis.setInterval>
const sync=()=>{void game.sync()}
const visible=()=>{if(document.visibilityState==='visible'){now.value=systemClock.nowMs();sync()}}
onMounted(()=>{
  void game.start()
  globalThis.addEventListener('online',sync)
  document.addEventListener('visibilitychange',visible)
  timer=globalThis.setInterval(visible,60_000)
  dayTimer=globalThis.setInterval(()=>{if(document.visibilityState==='visible')now.value=systemClock.nowMs()},1000)
})
onBeforeUnmount(()=>{
  globalThis.removeEventListener('online',sync)
  document.removeEventListener('visibilitychange',visible)
  globalThis.clearTimeout(toastTimer);globalThis.clearTimeout(errorTimer)
  globalThis.clearInterval(timer);globalThis.clearInterval(dayTimer);game.stop()
})
</script>
<template>
  <SandboxPanel v-if="game.sandbox&&!focusedBoard" :dispatch="game.dispatch" :set-day="game.setSandboxDay" @bonus="openBonus()" @boss="showBossPreview" />
  <StoryOverlay v-if="previewBoss" :key="previewBoss.key" :scene="previewBoss" intro @done="previewBoss=null" />
  <SeasonSnow v-if="winter&&game.auth==='signed-in'" />
  <UpdatePrompt v-if="needRefresh&&!updateDismissed&&(page==='home'||page==='profile')&&game.auth==='signed-in'&&game.view.state&&!previewBoss" :pending="game.view.pending>0" :busy="updating" @later="updateDismissed=true" @update="installUpdate" />
  <main class="ship-shell" :class="{'in-sandbox':game.sandbox&&!focusedBoard,'winter-theme':winter,'with-currencies':currenciesVisible,'with-campaign':page==='campaign'}">
    <header v-if="page==='home'||game.auth!=='signed-in'" :class="{'home-header':page==='home'&&game.auth==='signed-in'}">
      <a v-if="page==='home'&&game.auth==='signed-in'" class="hq-link" href="/shtab/" aria-label="Вернуться в Штаб"><img :src="artUrl('nav-hq')" alt="" width="36" height="36"></a>
      <h1>Cognitive Ship RPG</h1>
      <SyncStatus v-if="page==='home'&&game.auth==='signed-in'" :offline="game.view.offline" :pending="game.view.pending" :busy="game.view.busy" :blocked="game.view.blocked" :notice="game.view.notice" @sync="manualSync" />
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
    <div v-if="rewardToast||actionError" class="game-notifications">
    <aside v-if="actionError" class="game-reward-toast game-action-error" role="status">{{ actionError }}</aside>
    <aside v-if="rewardToast" class="game-reward-toast" role="status">
      <span>{{ rewardToast }}</span><button type="button" aria-label="Закрыть уведомление" @click="rewardToast=''">×</button>
    </aside>

    </div>
  </main>
</template>

<style scoped>
.ship-shell {isolation:isolate}
.ship-shell.with-campaign{padding:0;gap:0}
.ship-shell.with-campaign.in-sandbox{padding-top:calc(24px + env(safe-area-inset-top))}
.ship-shell.with-campaign.in-sandbox :deep(.campaign-polished){height:calc(100dvh - 24px - env(safe-area-inset-top));padding-top:0}
.ship-shell.in-sandbox {--cabin-top:calc(24px + env(safe-area-inset-top));padding-top:calc(24px + env(safe-area-inset-top) + var(--ship-space))}
.winter-theme {--ship-bg:#102333;--ship-accent:#efd080;--ship-text:#e4f5ff;color:var(--ship-text)}
.home-header { display:flex; align-items:center; gap:10px; }

.home-header h1 {flex:1;min-width:0;font-size:clamp(15px,4.6vw,20px)}
.hq-link img { object-fit:contain; }
.game-notifications { position:fixed; left:12px; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); z-index:40; margin:auto; max-width:420px; display:grid; gap:8px; pointer-events:none; }
.with-currencies .game-notifications { bottom:calc(var(--currency-bar-height) + env(safe-area-inset-bottom) + 12px); }
.game-notifications > aside { pointer-events:auto; }
.game-reward-toast { margin:0; padding:12px; display:flex; align-items:center; justify-content:space-between; gap:12px; background:var(--ship-bg); color:inherit; border:1px solid #eac66a; border-radius:12px; box-shadow:0 4px 20px #0008; }
.game-reward-toast button { color:inherit; background:transparent; border:0; font-size:1.4rem; cursor:pointer; }
</style>
