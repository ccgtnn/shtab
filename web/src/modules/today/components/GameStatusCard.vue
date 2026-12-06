<script setup lang="ts">
import type { GameStatus } from '@/api'
defineProps<{status:GameStatus}>()
const labels={morning:'утро',day:'день',evening:'вечер'}
const states={done:'выполнено',ready:'доступно',missed:'пропущено',upcoming:'впереди'}
</script>
<template>
  <a class="game-status-card" href="/shtab/idle-game/" aria-label="Открыть Cognitive Ship">
    <template v-if="!status.has_save">Начни игру 🚀</template>
    <template v-else>
      <strong>Cognitive Ship</strong>
      <div class="game-status-row">
        <span>Тренировка</span>
        <span class="game-status-zones">
          <span v-for="zone in status.zones" :key="zone.zone" class="game-status-zone" :aria-label="labels[zone.zone]+': '+states[zone.state]">
            <i class="game-status-dot" :class="zone.state" aria-hidden="true" />{{ labels[zone.zone] }}
          </span>
        </span>
      </div>
      <div class="game-status-row game-status-rewards">
        <span>{{ status.unclaimed_count?'Награды Штаба: '+status.unclaimed_count+' не забраны':'Награды забраны ✓' }}</span>
        <span v-if="status.afk_percent!==null">AFK {{ Math.round(status.afk_percent) }}%</span>
      </div>
    </template>
  </a>
</template>
<style scoped>
.game-status-card { display:grid; gap:var(--space-2); padding:var(--space-3); background:var(--card); border:1px solid var(--border); border-radius:var(--radius); color:var(--text); text-decoration:none; min-height:48px; align-content:center; }
.game-status-card:focus-visible { outline:2px solid var(--yellow); }
.game-status-row { display:flex; align-items:center; justify-content:space-between; gap:var(--space-2); flex-wrap:wrap; font-size:var(--text-sm); }
.game-status-zones { display:flex; gap:var(--space-2); flex-wrap:wrap; }
.game-status-zone { display:inline-flex; align-items:center; gap:var(--space-1); }
.game-status-dot { display:inline-block; width:.65rem; height:.65rem; border-radius:50%; border:1px solid transparent; }
.game-status-dot.done { background:var(--green); }
.game-status-dot.ready { background:var(--yellow); animation:game-status-pulse 2s ease-in-out infinite; }
.game-status-dot.missed { background:var(--muted); opacity:.6; }
.game-status-dot.upcoming { border-color:var(--muted); opacity:.45; }
.game-status-rewards { color:var(--muted); }
@keyframes game-status-pulse { 50% { opacity:.55; } }
@media (prefers-reduced-motion:reduce) { .game-status-dot.ready { animation:none; } }
</style>
