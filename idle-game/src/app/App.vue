<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
const { needRefresh, updateServiceWorker } = useRegisterSW()
</script>
<template>
  <main class="ship-shell">
    <section class="ship-placeholder" aria-labelledby="ship-title">
      <h1 id="ship-title">Cognitive Ship RPG — скоро</h1>
    </section>
    <aside v-if="needRefresh" class="ship-update" role="status">
      <p>Доступно обновление</p>
      <button type="button" @click="updateServiceWorker(true)">Обновить</button>
      <button type="button" @click="needRefresh = false">Позже</button>
    </aside>
  </main>
</template>
