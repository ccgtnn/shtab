<script setup lang="ts">
import { onMounted, onBeforeUnmount, defineAsyncComponent, ref, watch } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useGameStore } from './store'
import CurrencyBar from './ship/CurrencyBar.vue'
import ShipPanel from './ship/ShipPanel.vue'
import TrainingPanel from './training/TrainingPanel.vue'
const { needRefresh, updateServiceWorker } = useRegisterSW()
const game=useGameStore()
const StroopView=defineAsyncComponent(()=>import('./brain/StroopView.vue'))
const MemoryView=defineAsyncComponent(()=>import('./brain/MemoryView.vue'))
const HiddenRuleView=defineAsyncComponent(()=>import('./brain/HiddenRuleView.vue'))
const NbackView=defineAsyncComponent(()=>import('./brain/NbackView.vue'))
const TrainingView=defineAsyncComponent(()=>import('./training/TrainingView.vue'))
const page=ref<'home'|'brain'|'stroop'|'memory'|'hiddenrule'|'nback'|'training'>('home')
watch(()=>game.auth, auth=>{if(auth!=='signed-in')page.value='home'})
let timer: ReturnType<typeof globalThis.setInterval>
const sync=()=>{void game.sync()}
const visible=()=>{if(document.visibilityState==='visible')sync()}
onMounted(()=>{
  void game.start()
  globalThis.addEventListener('online',sync)
  document.addEventListener('visibilitychange',visible)
  timer=globalThis.setInterval(visible,60_000)
})
onBeforeUnmount(()=>{
  globalThis.removeEventListener('online',sync)
  document.removeEventListener('visibilitychange',visible)
  globalThis.clearInterval(timer);game.stop()
})
const mark=(done:boolean)=>done?'✓':'—'
</script>
<template>
  <main class="ship-shell">
    <header><h1>Cognitive Ship RPG</h1></header>
    <section v-if="game.auth==='signed-out'" class="ship-placeholder">
      <h2>Войдите в Штаб</h2><a class="ship-button" href="/shtab/">Открыть Штаб</a>
    </section>
    <section v-else-if="game.auth==='loading'" class="ship-placeholder">Загрузка…</section>
    <section v-else-if="game.auth==='error'" class="ship-placeholder">
      <p>{{ game.view.notice }}</p><button class="ship-button" @click="game.start()">Повторить</button>
      <a class="ship-button" href="/shtab/">Открыть Штаб</a>
    </section>
    <template v-else-if="page==='brain'">
      <section class="ship-placeholder"><h2>Тренажёры</h2><p class="ship-small">Тренажёр внимания и памяти, не тест IQ</p></section>
      <button class="ship-button" :disabled="!game.view.state||game.view.blocked" @click="page='stroop'">Тест Струпа · Ранг {{ game.view.state?.brain.stroop?.rank ?? 1 }} · сложность {{ game.view.state?.brain.stroop?.difficulty ?? 10 }}</button>
      <button class="ship-button" :disabled="!game.view.state||game.view.blocked" @click="page='memory'">Мемори · Ранг {{ game.view.state?.brain.memory?.rank ?? 1 }} · сложность {{ game.view.state?.brain.memory?.difficulty ?? 10 }}</button>
      <button class="ship-button" :disabled="!game.view.state||game.view.blocked" @click="page='hiddenrule'">Скрытое правило · Ранг {{ game.view.state?.brain.hiddenrule?.rank ?? 1 }} · сложность {{ game.view.state?.brain.hiddenrule?.difficulty ?? 10 }}</button>
      <button class="ship-button" :disabled="!game.view.state||game.view.blocked" @click="page='nback'">N-Back · Ранг {{ game.view.state?.brain.nback?.rank ?? 1 }} · сложность {{ game.view.state?.brain.nback?.difficulty ?? 10 }}</button>
      <div class="ship-actions"><button class="ship-button" @click="page='home'">Назад</button></div>
    </template>
    <StroopView v-else-if="page==='stroop'" @back="page='brain'" />
    <MemoryView v-else-if="page==='memory'" @back="page='brain'" />
    <HiddenRuleView v-else-if="page==='hiddenrule'" @back="page='brain'" />
    <NbackView v-else-if="page==='nback'" @back="page='brain'" />
    <TrainingView v-else-if="page==='training'" @back="page='home'" />
    <template v-else>
      <p class="ship-status" role="status">{{ game.view.offline ? 'Нет сети' : game.view.pending ? 'Ожидает отправки ('+game.view.pending+')' : game.view.busy ? 'Синхронизация…' : game.view.blocked ? 'Сохранение недоступно' : 'Синхронизировано' }}</p>
      <template v-if="game.view.state">
        <CurrencyBar :balances="game.view.state.balances" />
        <ShipPanel :state="game.view.state" :busy="game.view.busy||game.view.blocked" :dispatch="game.dispatch" />
      </template>
      <section class="ship-placeholder ship-home-card">
        <h2>Сегодня из Штаба</h2>
        <dl v-if="game.view.feed" class="ship-feed">
          <dt>Сон</dt><dd>{{ mark(game.view.feed.today.sleep_logged) }}</dd>
          <dt>Отбой</dt><dd>{{ mark(game.view.feed.today.bed_before_target) }}</dd>
          <dt>Штанга</dt><dd>{{ mark(game.view.feed.today.workout_done) }}</dd>
          <dt>Рекорд</dt><dd>{{ mark(game.view.feed.today.workout_is_pr) }}</dd>
          <dt>Привычки</dt><dd>{{ game.view.feed.today.habits_done }}/{{ game.view.feed.today.habits_total }} · {{ game.view.feed.today.habits_points_done }} из {{ game.view.feed.today.habits_points_total }} очков</dd>
          <dt>Дело дня</dt><dd>{{ mark(game.view.feed.today.main_task_done) }}</dd>
        </dl>
        <p v-else>Сводка пока недоступна.</p>
        <button class="ship-button" :disabled="game.view.busy||game.view.blocked||!game.view.state||!game.view.feed" @click="game.claim()">Забрать</button>
      </section>
      <TrainingPanel @open="page='training'" />
      <section class="ship-placeholder ship-home-card">
        <h2>Тренажёры</h2>
        <button class="ship-button" :disabled="!game.view.state||game.view.blocked" @click="page='brain'">Открыть тренажёры</button>
      </section>
      <p v-if="game.view.state?.clockRollback" class="ship-warning">Обнаружен откат часов. Доход за интервал не начислен.</p>
      <p v-if="game.view.notice" class="ship-warning" role="status">{{ game.view.notice }}</p>
    </template>
    <aside v-if="needRefresh" class="ship-update" role="status">
      <p>Доступно обновление</p>
      <button type="button" @click="updateServiceWorker(true)">Обновить</button>
    </aside>
  </main>
</template>
