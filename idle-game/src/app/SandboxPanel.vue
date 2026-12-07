<script setup lang="ts">
import { ref } from 'vue'
import type { Command } from '../meta'
defineProps<{setDay?:(day:string)=>boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const emit=defineEmits<{bonus:[];boss:[number]}>()
const previewChapter=ref(1)
const level=ref(60)
const open=ref(false)
function exit() {
  const url=new globalThis.URL(globalThis.location.href)
  url.searchParams.delete('sandbox')
  globalThis.location.replace(url.href)
}
</script>
<template>
  <aside class="sandbox-bar">
    <strong>🧪 ПЕСОЧНИЦА — прогресс не сохраняется</strong>
    <button type="button" @click="exit">Выйти</button>
  </aside>
  <button type="button" class="sandbox-launcher" aria-label="Настройки песочницы" aria-controls="sandbox-settings" :aria-expanded="open" @click="open=!open">🧪</button>
  <div v-show="open" class="sandbox-overlay" @click.self="open=false">
    <section id="sandbox-settings" class="sandbox-sheet" role="dialog" aria-modal="true" aria-label="Настройки песочницы" @keydown.esc="open=false">
      <header><h2>Песочница</h2><button type="button" aria-label="Закрыть настройки песочницы" @click="open=false">✕</button></header>
      <div class="sandbox-controls">
        <label>Игровой день <input type="date" @change="setDay?.(($event.target as HTMLInputElement).value)"></label>
        <label>Максимальная пройденная глава
          <select @change="dispatch({type:'sandbox-chapter',chapter:Number(($event.target as HTMLSelectElement).value)})">
            <option disabled selected>Выберите</option>
            <option v-for="chapter in [10,25,40,55,70,90]" :key="chapter">{{ chapter }}</option>
          </select>
        </label>
        <button class="ship-button" @click="open=false;emit('bonus')">Бонусная игра</button>
        <label>Глава для появления босса
          <select v-model.number="previewChapter"><option v-for="chapter in 20" :key="chapter" :value="chapter">{{ chapter }}</option></select>
        </label>
        <button class="ship-button" @click="open=false;emit('boss',previewChapter)">Показать появление босса</button>
        <label>Уровень <input v-model.number="level" type="number" min="1" max="100"></label>
        <button class="ship-button" @click="dispatch({type:'sandbox-level',level})">Поднять команде уровень до {{ level }}</button>
        <button class="ship-button" @click="dispatch({type:'sandbox-resources'})">+100 000 всех ресурсов</button>
        <button class="ship-button" @click="dispatch({type:'sandbox-equipment'})">+20 случайных вещей текущей главы</button>
      </div>
    </section>
  </div>
</template>
<style scoped>
.sandbox-bar {position:fixed;inset:0 0 auto;z-index:84;height:calc(24px + env(safe-area-inset-top));padding:env(safe-area-inset-top) 8px 0;display:flex;align-items:center;gap:6px;background:#ffdf00;color:#171100;white-space:nowrap}
.sandbox-bar strong {flex:1;min-width:0;font-size:clamp(9px,2.6vw,12px);overflow:hidden;text-overflow:ellipsis}
.sandbox-bar button {flex:none;border:0;border-radius:4px;background:#171100;color:#ffdf00;font-size:11px;padding:2px 6px;cursor:pointer}
.sandbox-launcher {position:fixed;right:calc(12px + env(safe-area-inset-right));bottom:calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom) + 12px);z-index:82;width:48px;height:48px;border:0;border-radius:50%;background:#ffdf00;color:#171100;box-shadow:0 3px 16px #0008;font-size:24px;cursor:pointer}
.sandbox-overlay {position:fixed;inset:0;z-index:81;background:#000a;display:flex;align-items:flex-end;justify-content:center}
.sandbox-sheet {width:min(100%,var(--ship-max-width));max-height:calc(90dvh - 24px - env(safe-area-inset-top));overflow:auto;background:var(--ship-bg);color:var(--ship-text);border:1px solid #ffdf00;border-radius:18px 18px 0 0;padding:16px max(16px,env(safe-area-inset-right)) calc(var(--currency-bar-height,58px) + env(safe-area-inset-bottom) + 76px) max(16px,env(safe-area-inset-left))}
.sandbox-sheet header {display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.sandbox-sheet h2 {margin:0;font-size:1.1rem}
.sandbox-sheet header button {width:36px;height:36px;border:0;border-radius:50%;background:var(--ship-card);color:inherit;font-size:20px;cursor:pointer}
.sandbox-controls {display:grid;gap:12px}
.sandbox-controls label {display:flex;align-items:center;justify-content:space-between;gap:12px}
.sandbox-controls input,.sandbox-controls select {min-width:0;max-width:55%;padding:8px;border-radius:6px;background:var(--ship-card);color:inherit;border:1px solid #ffffff33;font:inherit}
.sandbox-controls input[type="number"] {width:70px}
</style>
