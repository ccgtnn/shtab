<script setup lang="ts">
import { ref } from 'vue'
import type { Command } from '../meta'
defineProps<{setDay?:(day:string)=>boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const level=ref(60)
function exit() {
  const url=new globalThis.URL(globalThis.location.href)
  url.searchParams.delete('sandbox')
  globalThis.location.replace(url.href)
}
</script>
<template>
  <aside class="sandbox-panel">
    <strong>ПЕСОЧНИЦА — прогресс не сохраняется</strong>
    <button @click="exit">Выйти</button>
    <label>Игровой день <input type="date" @change="setDay?.(($event.target as HTMLInputElement).value)"></label>
    <label>Максимальная пройденная глава
      <select @change="dispatch({type:'sandbox-chapter',chapter:Number(($event.target as HTMLSelectElement).value)})">
        <option disabled selected>Выберите</option>
        <option v-for="chapter in [10,25,40,55,70,90]" :key="chapter">{{ chapter }}</option>
      </select>
    </label>
    <label>Уровень <input v-model.number="level" type="number" min="1" max="100"></label>
    <button @click="dispatch({type:'sandbox-level',level})">Поднять команде уровень до {{ level }}</button>
    <button @click="dispatch({type:'sandbox-resources'})">+100 000 всех ресурсов</button>
    <button @click="dispatch({type:'sandbox-equipment'})">+20 случайных вещей текущей главы</button>
  </aside>
</template>
<style scoped>
.sandbox-panel {position:sticky;top:0;z-index:50;display:flex;flex-wrap:wrap;gap:8px;background:#ffdf00;color:#171100;padding:12px}
.sandbox-panel strong {width:100%}
input {width:60px}
input[type="date"] {width:auto;max-width:100%}
</style>
